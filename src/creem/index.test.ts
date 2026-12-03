import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InviteRequest } from '../../shared/types.ts';

const m = vi.hoisted(() => ({
  ctor: vi.fn(),
  productsSearch: vi.fn(),
  productsCreate: vi.fn(),
  createInvite: vi.fn(),
  listInvites: vi.fn(),
  list: vi.fn(),
  listCommissions: vi.fn(),
  checkoutsCreate: vi.fn(),
}));

vi.mock('creem', () => ({
  Creem: class {
    products = { search: m.productsSearch, create: m.productsCreate };
    affiliates = {
      createInvite: m.createInvite,
      listInvites: m.listInvites,
      list: m.list,
      listCommissions: m.listCommissions,
    };
    checkouts = { create: m.checkoutsCreate };
    constructor(opts: unknown) {
      m.ctor(opts);
    }
  },
}));

/** A one-page CREEM PageIterator. */
function pages<T>(items: T[]) {
  const page = { result: { items } };
  return { ...page, async *[Symbol.asyncIterator]() { yield page; } };
}

function httpError(statusCode: number, msg: string) {
  return Object.assign(new Error(msg), { statusCode });
}

const product = {
  id: 'prod_1',
  name: 'Affiliate Radar demo',
  price: 2900,
  currency: 'USD',
  status: 'active',
  externalId: 'affiliate-radar-demo',
};

const offer = { commissionPercent: 30 } as unknown as InviteRequest['offer'];
const req = (domain: string, sendTo: string): InviteRequest => ({ domain, name: domain, sendTo, offer });

let creem: typeof import('./index.ts');

beforeEach(async () => {
  for (const fn of Object.values(m)) fn.mockReset();
  // shared/cache.ts reads DATA_DIR when it loads; resetModules below makes it load again per test.
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'creem-'));
  process.env.CREEM_API_KEY = 'creem_test_fake';
  process.env.INVITE_INBOX = 'team@x.com';
  vi.resetModules();
  creem = await import('./index.ts');
});

afterEach(() => {
  delete process.env.CREEM_API_KEY;
  delete process.env.INVITE_INBOX;
});

describe('status', () => {
  it('reports not configured without a key and never calls CREEM', async () => {
    delete process.env.CREEM_API_KEY;
    const s = await creem.status();
    expect(s).toEqual({ configured: false, mode: 'test', error: 'CREEM_API_KEY is not set' });
    expect(m.ctor).not.toHaveBeenCalled();
  });

  it('uses the test server and finds the demo product by external_id', async () => {
    m.productsSearch.mockResolvedValue(pages([product]));
    const s = await creem.status();
    expect(m.ctor).toHaveBeenCalledWith({ server: 'test', apiKey: 'creem_test_fake' });
    expect(s).toEqual({
      configured: true,
      mode: 'test',
      product: { id: 'prod_1', name: 'Affiliate Radar demo', priceCents: 2900, currency: 'USD' },
    });
    expect(m.productsCreate).not.toHaveBeenCalled();
  });

  it('creates the demo product when it is missing', async () => {
    m.productsSearch.mockResolvedValue(pages([]));
    m.productsCreate.mockResolvedValue({ headers: {}, result: { ...product, id: 'prod_new' } });
    const s = await creem.status();
    expect(m.productsCreate).toHaveBeenCalledOnce();
    expect(m.productsCreate.mock.calls[0][0].createProductRequestEntity.externalId).toBe('affiliate-radar-demo');
    expect(s.product?.id).toBe('prod_new');
  });

  it('never throws: a bad key becomes an error', async () => {
    m.productsSearch.mockRejectedValue(httpError(401, 'Unauthorized'));
    const s = await creem.status();
    expect(s.configured).toBe(false);
    expect(s.mode).toBe('test');
    expect(s.error).toMatch(/Unauthorized/);
  });
});

describe('sendInvites', () => {
  it('sends one invite per request and maps 409 to duplicate', async () => {
    m.createInvite.mockImplementation(async ({ email }: { email: string }) => {
      if (email === 'team+b-com@x.com') throw httpError(409, 'Conflict');
      return { id: 'inv_a', email, status: 'pending', createdAt: 1764763200, mode: 'test', object: 'invite' };
    });
    const res = await creem.sendInvites([req('a.com', 'team+a-com@x.com'), req('b.com', 'team+b-com@x.com')]);
    expect(m.createInvite).toHaveBeenCalledTimes(2);
    expect(res[0]).toMatchObject({ domain: 'a.com', sentTo: 'team+a-com@x.com', inviteId: 'inv_a', status: 'pending', mode: 'test' });
    expect(res[0].createdAt).toBe(new Date(1764763200 * 1000).toISOString());
    expect(res[1]).toMatchObject({ domain: 'b.com', status: 'duplicate', mode: 'test' });
  });

  it('refuses addresses that are not INVITE_INBOX aliases and never sends them', async () => {
    m.createInvite.mockResolvedValue({ id: 'inv', email: 'x', status: 'pending', createdAt: 0 });
    const res = await creem.sendInvites([req('a.com', 'owner@a.com'), req('b.com', 'team@x.com')]);
    expect(m.createInvite).not.toHaveBeenCalled();
    expect(res.map((r) => r.status)).toEqual(['failed', 'failed']);
    expect(res[0].error).toMatch(/not an alias of INVITE_INBOX/);
  });

  it('explains a 404 (no affiliate program) in plain words', async () => {
    m.createInvite.mockRejectedValue(
      httpError(404, 'This store has no affiliate program to invite into. Create a program first.'),
    );
    const [res] = await creem.sendInvites([req('a.com', 'team+a-com@x.com')]);
    expect(res.status).toBe('failed');
    expect(res.error).toBe(
      'CREEM has no affiliate program yet. Create one in the CREEM dashboard (Affiliate Hub), then send again.',
    );
  });

  it('turns other failures into failed items without throwing', async () => {
    m.createInvite.mockRejectedValue(httpError(500, 'boom'));
    const res = await creem.sendInvites([req('a.com', 'team+a-com@x.com')]);
    expect(res).toEqual([{ domain: 'a.com', sentTo: 'team+a-com@x.com', status: 'failed', mode: 'test', error: 'boom' }]);
  });

  it('fails every item without a key', async () => {
    delete process.env.CREEM_API_KEY;
    const res = await creem.sendInvites([req('a.com', 'team+a-com@x.com')]);
    expect(res[0]).toMatchObject({ status: 'failed', error: 'CREEM_API_KEY is not set' });
  });
});

describe('listInvites', () => {
  it('maps addresses back to the domains they were sent for and keeps unknown emails', async () => {
    m.createInvite.mockImplementation(async ({ email }: { email: string }) => ({ id: 'i', email, status: 'pending', createdAt: 0 }));
    await creem.sendInvites([req('blog.example.co.uk', 'team+blog-example-co-uk@x.com')]);
    m.listInvites.mockResolvedValue(
      pages([
        { id: 'inv_1', email: 'Team+Blog-Example-Co-Uk@x.com', status: 'accepted', createdAt: 1764763200000 },
        { id: 'inv_2', email: 'stranger@y.com', status: 'pending', createdAt: 1764763200 },
      ]),
    );
    const res = await creem.listInvites();
    expect(res[0]).toMatchObject({ domain: 'blog.example.co.uk', status: 'accepted', inviteId: 'inv_1', mode: 'test' });
    expect(res[1]).toMatchObject({ domain: 'stranger@y.com', sentTo: 'stranger@y.com', status: 'pending' });
  });
});

describe('getSales', () => {
  it('returns affiliates with commissions, mapped to domains, as test data', async () => {
    m.createInvite.mockImplementation(async ({ email }: { email: string }) => ({ id: 'i', email, status: 'pending', createdAt: 0 }));
    await creem.sendInvites([req('a.com', 'team+a-com@x.com')]);
    m.list.mockResolvedValue(
      pages([
        { id: 'aff_1', email: 'team+a-com@x.com', name: 'A', status: 'active', referralCode: 'ACODE', referralLink: 'https://r/a', clicks: 12, conversions: 2, earnings: 1740, currency: 'USD' },
        { id: 'aff_2', email: 'other@y.com', name: null, status: 'active', referralCode: 'B', referralLink: 'https://r/b', clicks: 0, conversions: 0, earnings: 0, currency: 'USD' },
      ]),
    );
    m.listCommissions.mockImplementation(async ({ id }: { id: string }) =>
      pages(id === 'aff_1' ? [{ id: 'com_1', affiliate: 'aff_1', amount: 870, currency: 'USD', status: 'pending', sale: 'tx_1', createdAt: 1764763200 }] : []),
    );
    const sales = await creem.getSales();
    expect(m.listCommissions).toHaveBeenCalledTimes(2);
    expect(sales[0]).toMatchObject({
      affiliateId: 'aff_1',
      domain: 'a.com',
      referralCode: 'ACODE',
      clicks: 12,
      conversions: 2,
      earningsCents: 1740,
      testData: true,
    });
    expect(sales[0].commissions).toEqual([
      { id: 'com_1', amountCents: 870, currency: 'USD', status: 'pending', sale: 'tx_1', tier: 1, createdAt: new Date(1764763200 * 1000).toISOString() },
    ]);
    expect(sales[1]).toMatchObject({ affiliateId: 'aff_2', domain: undefined, name: 'other@y.com', testData: true, commissions: [] });
  });
});

describe('createTestCheckout', () => {
  it('creates a checkout for the demo product with the affiliate code', async () => {
    m.productsSearch.mockResolvedValue(pages([product]));
    m.checkoutsCreate.mockResolvedValue({ id: 'ch_1', checkoutUrl: 'https://checkout.creem.io/ch_1' });
    const res = await creem.createTestCheckout('ACODE');
    expect(m.checkoutsCreate).toHaveBeenCalledWith({ productId: 'prod_1', affiliateCode: 'ACODE' });
    expect(res).toEqual({ checkoutUrl: 'https://checkout.creem.io/ch_1', mode: 'test' });
  });
});

describe('createSubscriptionCheckout', () => {
  const sub = {
    id: 'prod_sub',
    name: 'LIFO Agent Visibility',
    price: 14900,
    currency: 'EUR',
    status: 'active',
    externalId: 'lifo-agent-visibility',
  };

  it('reuses the active subscription product and checks out with its id', async () => {
    m.productsSearch.mockResolvedValue(pages([{ ...sub, id: 'prod_old', status: 'archived' }, sub]));
    m.checkoutsCreate.mockResolvedValue({ id: 'ch_2', checkoutUrl: 'https://checkout.creem.io/ch_2' });
    const res = await creem.createSubscriptionCheckout();
    expect(m.productsSearch).toHaveBeenCalledWith({ externalId: 'lifo-agent-visibility', pageSize: 10 });
    expect(m.productsCreate).not.toHaveBeenCalled();
    expect(m.checkoutsCreate).toHaveBeenCalledWith({ productId: 'prod_sub' });
    expect(res).toEqual({ checkoutUrl: 'https://checkout.creem.io/ch_2', mode: 'test' });
  });

  it('creates a monthly recurring 149 EUR product when it is missing, and caches it', async () => {
    m.productsSearch.mockResolvedValue(pages([]));
    m.productsCreate.mockResolvedValue({ headers: {}, result: { ...sub, id: 'prod_new' } });
    m.checkoutsCreate.mockResolvedValue({ id: 'ch_3', checkoutUrl: 'https://checkout.creem.io/ch_3' });
    await creem.createSubscriptionCheckout();
    await creem.createSubscriptionCheckout();
    expect(m.productsCreate).toHaveBeenCalledOnce();
    expect(m.productsCreate.mock.calls[0][0].createProductRequestEntity).toMatchObject({
      externalId: 'lifo-agent-visibility',
      name: 'LIFO Agent Visibility',
      price: 14900,
      currency: 'EUR',
      billingType: 'recurring',
      billingPeriod: 'every-month',
      taxCategory: 'saas',
      status: 'active',
    });
    expect(m.productsSearch).toHaveBeenCalledOnce();
    expect(m.checkoutsCreate).toHaveBeenLastCalledWith({ productId: 'prod_new' });
  });

  it('does not touch the demo product', async () => {
    m.productsSearch.mockImplementation(async ({ externalId }: { externalId: string }) =>
      pages(externalId === 'affiliate-radar-demo' ? [product] : [sub]),
    );
    m.checkoutsCreate.mockResolvedValue({ id: 'ch', checkoutUrl: 'https://checkout.creem.io/ch' });
    await creem.createSubscriptionCheckout();
    await creem.createTestCheckout('ACODE');
    expect(m.checkoutsCreate.mock.calls).toEqual([[{ productId: 'prod_sub' }], [{ productId: 'prod_1', affiliateCode: 'ACODE' }]]);
  });

  it('throws without a key and never calls CREEM', async () => {
    delete process.env.CREEM_API_KEY;
    await expect(creem.createSubscriptionCheckout()).rejects.toThrow(/CREEM_API_KEY is not set/);
    expect(m.ctor).not.toHaveBeenCalled();
  });

  it('throws when CREEM returns no checkout_url', async () => {
    m.productsSearch.mockResolvedValue(pages([sub]));
    m.checkoutsCreate.mockResolvedValue({ id: 'ch_4' });
    await expect(creem.createSubscriptionCheckout()).rejects.toThrow(/ch_4 without a checkout_url/);
  });
});
