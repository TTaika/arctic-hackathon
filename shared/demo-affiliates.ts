// Test data for the affiliate loop. CREEM's affiliate program exists in live mode only, so in the
// demo no invitation is sent and no sale happens. These functions make up invitations and sales,
// deterministically, from what the ranking knows. Everything they return carries source 'demo'
// and testData true, and the UI labels it. Nothing here calls CREEM.
import type { AffiliateSales, Commission, InviteRequest, InviteResult, RankingResult, SourceKind } from './types.ts';

/** Price of the demo product in cents, the same as the CREEM test product. */
export const DEMO_PRICE_CENTS = 2900;

/** Share of clicks that buy, by kind of source. Review and comparison readers are closest to a purchase. */
const CONVERSION_RATE: Partial<Record<SourceKind, number>> = {
  'review-site': 0.04,
  'comparison-site': 0.04,
  blog: 0.025,
  newsletter: 0.03,
};
const DEFAULT_RATE = 0.015;

export function demoInvites(reqs: InviteRequest[], now = new Date()): InviteResult[] {
  return reqs.map((r, i) => ({
    domain: r.domain,
    sentTo: r.sendTo,
    inviteId: `demo_inv_${slug(r.domain)}`,
    status: 'pending',
    mode: 'test',
    source: 'demo',
    createdAt: new Date(now.getTime() + i).toISOString(),
  }));
}

/**
 * Made-up sales for the invited sources. Three of four invitees "accept" (by score order, every
 * fourth stays pending). Clicks follow how often the source appeared in the simulated searches,
 * conversions follow the kind of source, earnings follow the suggested commission.
 */
export function demoSales(
  invites: InviteResult[],
  ranking: RankingResult,
  now = new Date(),
): { invites: InviteResult[]; sales: AffiliateSales[] } {
  const byDomain = new Map(ranking.sources.map((s) => [s.domain, s]));
  const ordered = [...invites]
    .filter((i) => i.source === 'demo' && byDomain.has(i.domain))
    .sort((a, b) => byDomain.get(b.domain)!.score - byDomain.get(a.domain)!.score || a.domain.localeCompare(b.domain));

  const sales: AffiliateSales[] = [];
  const status = new Map<string, InviteResult['status']>();
  ordered.forEach((invite, i) => {
    const accepted = i % 4 !== 3;
    status.set(invite.domain, accepted ? 'accepted' : 'pending');
    if (!accepted) return;
    const s = byDomain.get(invite.domain)!;
    const clicks = 20 + s.metrics.appearances * 6 + (s.metrics.citedIn ?? 0) * 15;
    const conversions = Math.round(clicks * (CONVERSION_RATE[s.kind] ?? DEFAULT_RATE));
    const perSale = Math.round((DEMO_PRICE_CENTS * (s.offer?.commissionPct ?? 0)) / 100);
    const commissions: Commission[] = Array.from({ length: conversions }, (_, n) => ({
      id: `demo_com_${slug(invite.domain)}_${n + 1}`,
      amountCents: perSale,
      currency: 'USD',
      status: 'pending',
      sale: `demo_txn_${slug(invite.domain)}_${n + 1}`,
      tier: 1,
      createdAt: now.toISOString(),
    }));
    sales.push({
      affiliateId: `demo_aff_${slug(invite.domain)}`,
      email: invite.sentTo,
      name: s.metrics.partnerSignals?.ownerName ?? invite.domain,
      domain: invite.domain,
      status: 'active',
      referralCode: `demo-${slug(invite.domain)}`,
      referralLink: '',
      clicks,
      conversions,
      earningsCents: perSale * conversions,
      currency: 'USD',
      commissions,
      testData: true,
      source: 'demo',
    });
  });

  return {
    invites: invites.map((i) => (status.has(i.domain) ? { ...i, status: status.get(i.domain)! } : i)),
    sales,
  };
}

function slug(domain: string): string {
  return domain.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
