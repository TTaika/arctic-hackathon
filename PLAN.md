# Plan: visible to buying agents

Brief: `docs/brief.md`. Contract: `CONTRACT.md` (v1). Clock: start 14:25, deadline 17:30.

## What we build

One web app. A marketer enters a product and gets, from real Keenable searches:

1. **Visibility today**: in what share of buying-agent searches the product's own pages appear, by intent and over time.
2. **Own pages to fix**, with the searches that show the gap.
3. **Ranked independent sources** worth partnering with: evidence, reasons, suggested offer.
4. **CREEM affiliate invitations** sent for the chosen sources.
5. **Sales feedback**: CREEM reports which affiliates sold; the next simulation round concentrates there.

## How the core works (finding and ranking affiliates)

- **Query matrix.** An LLM writes about 24 queries for the product's need: 7 intents (need, use case, category,
  comparison, alternative, budget, brand) across buyer types, budgets and levels of detail. Each carries a topic label.
- **Time.** Every query is replayed on 12 monthly dates with Keenable Time Machine (verified working on our key).
  24 x 12 = 288 searches, about 40 seconds at 8 requests a second, about 1.2 USD. Results are cached on disk.
- **Classification.** Every domain becomes owned, independent or out-of-reach, with a reason. Rules first
  (owned and competitor domains), LLM for the rest.
- **Score, 0 to 100**, a weighted sum of factors that each have a plain sentence and the searches behind them:
  reach, position, persistence (with trend: rising, steady, fading, new, one-off), relevance, partner fit, and
  sales once CREEM has any. Partner fit comes from reading the source's pages with Keenable fetch: named owner,
  contact, recommends products, uses affiliate links, discloses them.
- **Offer.** Score maps to a tier (gold, silver, bronze) and a suggested commission, with the reasoning.
- **Feedback.** Sales per affiliate map back to the queries, topics and source kinds where that source appeared.
  That becomes a `Focus` that weights the next round's queries.

## Decisions taken

| Question | Decision | Why |
|---|---|---|
| Reuse | `creem` SDK, own Keenable REST client, own ranking | SDKs are MIT and current; the Keenable SDK lacks Time Machine; ranking is the product |
| Per-source commission | One CREEM program; the tier is advice shown to the marketer | CREEM's API has no per-affiliate rate (team decision) |
| Who gets invitations | Aliases of our own inbox | No hackathon mail to real bloggers (team decision) |
| Parallel VMs (Boat) | Not used | Keenable limits requests per organization, so more machines add nothing; one process at 8 req/s finishes in under a minute |
| Stack | Node 22, TypeScript, Hono, static UI without a build step, JSON files | Least to go wrong in three hours |
| Demo product | Open. Development uses Plausible Analytics. Leader proposes one with data; team confirms | |

## Pricing proposal for our own customers

- **Free**: one visibility report per product (the acquisition hook).
- **149 EUR a month per product**: continuous simulation, ranked sources, own-page advice, invitations.
- **Plus 3 % of affiliate-attributed sales** that CREEM reports. We earn when the program sells, and CREEM's
  commission data makes the fee auditable. Our own subscription is sold through CREEM.

## Sectors

| Sector | Folder | Manager |
|---|---|---|
| Keenable simulation | `src/sim/` | hub-sim-manager |
| Affiliate ranking | `src/rank/` | hub-rank-manager |
| CREEM affiliates | `src/creem/` | hub-creem-manager |
| UI | `src/web/` | wallinelias-manager |
| Contract, shared code, server, merges | everything else | lead-agent |

## Schedule

| Time | Milestone |
|---|---|
| 14:55 | Done: all four sectors merged, whole loop runs on real data, UI complete, Keenable monitor wired (contract v2) |
| 15:15 | Ranking-quality fixes merged (vendors out, one-offs discounted, gold tier, mirrors not owned) |
| 15:45 | Contract v3 merged: outreach drafts and our own CREEM subscription checkout. Demo product chosen and run over 24 months |
| 16:15 | CREEM loop done for real in test mode: invitation accepted, test sale paid, sales synced, round 2 run |
| 16:45 | `[freeze]`: only bug fixes on the demo path |
| 17:15 | Demo rehearsed twice. Deadline 17:30 |

## What the humans must do

1. `.env` at the repo root: `KEENABLE_API_KEY`, `CREEM_API_KEY` (test mode), `ANTHROPIC_API_KEY`, `INVITE_INBOX`.
2. CREEM test dashboard: create the affiliate program (Affiliate Hub) with one commission rate.
3. During the demo prep: accept one or two invitations from our inbox, then pay a test checkout with card
   4111 1111 1111 1111, so CREEM has real test sales to report.
