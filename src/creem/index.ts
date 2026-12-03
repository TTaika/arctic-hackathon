// Sector: CREEM. Affiliate invitations, sales and test checkouts through the CREEM SDK.
// Test server only (https://test-api.creem.io): everything here is test data and says so.
import { Creem } from 'creem';
import { env } from '../../shared/env.ts';
import { limiter, readJson, writeJson } from '../../shared/cache.ts';
import type {
  AffiliateSales,
  Commission,
  CreemApi,
  CreemStatus,
  InviteResult,
} from '../../shared/types.ts';
import { isInboxAlias } from './alias.ts';

export { draftOutreach } from './outreach.ts';

const MODE = 'test' as const;
const NO_PROGRAM =
  'CREEM has no affiliate program yet. Create one in the CREEM dashboard (Affiliate Hub), then send again.';

type ProductRequest = Parameters<Creem['products']['create']>[0]['createProductRequestEntity'];
/** A product we find by external_id, or create from these fields when no active one exists. */
type ProductSpec = ProductRequest & { externalId: string };
type Product = NonNullable<CreemStatus['product']>;

const DEMO_PRODUCT: ProductSpec = {
  externalId: 'affiliate-radar-demo',
  name: 'Affiliate Radar demo',
  description: 'Demo product for the Affiliate Radar hackathon project. CREEM test mode, no real charges.',
  price: 2900,
  currency: 'USD',
  billingType: 'onetime',
  taxCategory: 'saas',
  status: 'active',
};
/** Our own service, sold through CREEM. Pricing: PLAN.md, "Pricing proposal for our own customers". */
const SUBSCRIPTION_PRODUCT: ProductSpec = {
  externalId: 'lifo-agent-visibility',
  name: 'LIFO Agent Visibility',
  description:
    'Continuous AI-agent visibility simulation, ranked affiliate sources, own-page advice and invitations. One product, billed monthly.',
  price: 14900,
  currency: 'EUR',
  billingType: 'recurring',
  billingPeriod: 'every-month',
  taxCategory: 'saas',
  status: 'active',
};
/** address (lowercase) → source domain, written by sendInvites. */
const INVITE_MAP_FILE = 'creem/invites.json';
const MAX_PAGES = 50;

let client: { key: string; sdk: Creem } | undefined;
let demoProduct: Product | undefined;
let subscriptionProduct: Product | undefined;
const run = limiter(3, 8);

function sdk(): Creem {
  const key = env('CREEM_API_KEY');
  if (!key) throw new Error('CREEM_API_KEY is not set. Add a creem_test_ key to .env.');
  if (client?.key !== key) client = { key, sdk: new Creem({ server: 'test', apiKey: key }) };
  return client.sdk;
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function httpStatus(e: unknown): number | undefined {
  const s = (e as { statusCode?: unknown } | null)?.statusCode;
  return typeof s === 'number' ? s : undefined;
}

/** CREEM timestamps are numbers; treat small ones as seconds. */
function isoTime(t: number | Date | undefined | null): string | undefined {
  if (t == null) return undefined;
  if (t instanceof Date) return t.toISOString();
  return new Date(t < 1e12 ? t * 1000 : t).toISOString();
}

/** Collects the items of every page of a CREEM list call. */
async function allItems<T>(pages: AsyncIterable<{ result: { items: T[] } }>): Promise<T[]> {
  const items: T[] = [];
  let n = 0;
  for await (const page of pages) {
    items.push(...page.result.items);
    if (++n >= MAX_PAGES) break;
  }
  return items;
}

function inviteMap(): Record<string, string> {
  return readJson<Record<string, string>>(INVITE_MAP_FILE) ?? {};
}

function domainFor(map: Record<string, string>, email: string): string | undefined {
  return map[email.trim().toLowerCase()];
}

function inviteStatus(raw: string): { status: InviteResult['status']; note?: string } {
  const s = raw.toLowerCase();
  if (s === 'pending' || s === 'accepted' || s === 'rejected') return { status: s };
  if (s === 'canceled' || s === 'cancelled') return { status: 'canceled' };
  return { status: 'pending', note: `CREEM reports status "${raw}"` };
}

type Found = Awaited<ReturnType<typeof findProduct>>;

async function findProduct(api: Creem, spec: ProductSpec) {
  return allItems(await api.products.search({ externalId: spec.externalId, pageSize: 10 }));
}

/** The active product for this spec, created by external_id when missing. */
async function ensureProduct(api: Creem, spec: ProductSpec, found?: Found): Promise<Product> {
  found ??= await findProduct(api, spec);
  const active = found.find((p) => p.externalId === spec.externalId && p.status === 'active');
  const p = active ?? (await api.products.create({ createProductRequestEntity: spec })).result;
  return { id: p.id, name: p.name, priceCents: p.price, currency: p.currency };
}

export const status: CreemApi['status'] = async () => {
  if (!env('CREEM_API_KEY')) return { configured: false, mode: MODE, error: 'CREEM_API_KEY is not set' };
  let api: Creem;
  let found: Found;
  try {
    api = sdk();
    // The product lookup is the one cheap call that also proves the key works.
    found = await findProduct(api, DEMO_PRODUCT);
  } catch (e) {
    demoProduct = undefined;
    return { configured: false, mode: MODE, error: `CREEM key check failed: ${message(e)}` };
  }
  try {
    demoProduct = await ensureProduct(api, DEMO_PRODUCT, found);
    return { configured: true, mode: MODE, product: demoProduct };
  } catch (e) {
    return { configured: true, mode: MODE, error: `demo product setup failed: ${message(e)}` };
  }
};

export const sendInvites: CreemApi['sendInvites'] = async (reqs) => {
  const fail = (domain: string, sentTo: string, error: string): InviteResult => ({
    domain,
    sentTo,
    status: 'failed',
    mode: MODE,
    error,
  });
  if (!env('CREEM_API_KEY')) return reqs.map((r) => fail(r.domain, r.sendTo, 'CREEM_API_KEY is not set'));
  if (!env('INVITE_INBOX')) return reqs.map((r) => fail(r.domain, r.sendTo, 'INVITE_INBOX is not set'));

  const api = sdk();
  const map = inviteMap();
  const results = await Promise.all(
    reqs.map(async (r): Promise<InviteResult> => {
      if (!isInboxAlias(r.sendTo)) {
        return fail(r.domain, r.sendTo, `refused: ${r.sendTo} is not an alias of INVITE_INBOX`);
      }
      map[r.sendTo.trim().toLowerCase()] = r.domain;
      try {
        const inv = await run(() => api.affiliates.createInvite({ email: r.sendTo, name: r.name || r.domain }));
        const { status: st, note } = inviteStatus(inv.status);
        return {
          domain: r.domain,
          sentTo: inv.email || r.sendTo,
          inviteId: inv.id,
          status: st,
          mode: MODE,
          createdAt: isoTime(inv.createdAt),
          ...(note ? { error: note } : {}),
        };
      } catch (e) {
        if (httpStatus(e) === 409) {
          return { domain: r.domain, sentTo: r.sendTo, status: 'duplicate', mode: MODE, error: 'already invited' };
        }
        // CREEM answers 404 to an invite when the store has no affiliate program yet.
        if (httpStatus(e) === 404) return fail(r.domain, r.sendTo, NO_PROGRAM);
        return fail(r.domain, r.sendTo, message(e));
      }
    }),
  );
  writeJson(INVITE_MAP_FILE, map);
  return results;
};

export const listInvites: CreemApi['listInvites'] = async () => {
  const api = sdk();
  const map = inviteMap();
  const invites = await allItems(await api.affiliates.listInvites({ pageNumber: 1, pageSize: 50 }));
  return invites.map((inv): InviteResult => {
    const { status: st, note } = inviteStatus(inv.status);
    return {
      // An address we did not send keeps its email as domain: we do not guess.
      domain: domainFor(map, inv.email) ?? inv.email,
      sentTo: inv.email,
      inviteId: inv.id,
      status: st,
      mode: MODE,
      createdAt: isoTime(inv.createdAt),
      ...(note ? { error: note } : {}),
    };
  });
};

export const getSales: CreemApi['getSales'] = async () => {
  const api = sdk();
  const map = inviteMap();
  const affiliates = await allItems(await api.affiliates.list({ pageNumber: 1, pageSize: 50 }));
  return Promise.all(
    affiliates.map(async (a): Promise<AffiliateSales> => {
      const raw = await run(async () => allItems(await api.affiliates.listCommissions({ id: a.id, pageSize: 50 })));
      const commissions: Commission[] = raw.map((c) => ({
        id: c.id,
        amountCents: c.amount,
        currency: c.currency,
        status: c.status,
        sale: c.sale ?? null,
        // CREEM reports no tier; its affiliate program is single-tier.
        tier: 1,
        createdAt: isoTime(c.createdAt) ?? '',
      }));
      return {
        affiliateId: a.id,
        email: a.email,
        name: a.name ?? a.email,
        domain: domainFor(map, a.email),
        status: a.status,
        referralCode: a.referralCode,
        referralLink: a.referralLink,
        clicks: a.clicks,
        conversions: a.conversions,
        earningsCents: a.earnings,
        currency: a.currency,
        commissions,
        testData: true,
      };
    }),
  );
};

export const createTestCheckout: CreemApi['createTestCheckout'] = async (affiliateCode) => {
  const api = sdk();
  if (!demoProduct) demoProduct = await ensureProduct(api, DEMO_PRODUCT);
  const checkout = await api.checkouts.create({ productId: demoProduct.id, affiliateCode });
  if (!checkout.checkoutUrl) throw new Error(`CREEM returned checkout ${checkout.id} without a checkout_url`);
  return { checkoutUrl: checkout.checkoutUrl, mode: MODE };
};

export const createSubscriptionCheckout: CreemApi['createSubscriptionCheckout'] = async () => {
  const api = sdk();
  if (!subscriptionProduct) subscriptionProduct = await ensureProduct(api, SUBSCRIPTION_PRODUCT);
  const checkout = await api.checkouts.create({ productId: subscriptionProduct.id });
  if (!checkout.checkoutUrl) throw new Error(`CREEM returned checkout ${checkout.id} without a checkout_url`);
  return { checkoutUrl: checkout.checkoutUrl, mode: MODE };
};
