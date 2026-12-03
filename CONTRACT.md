# Contract

Version: v12

Only the leader edits this file. Workers request changes with a `[contract-change]` message.

## Types

All shapes live in `shared/types.ts`. That file is the source of truth; this page explains it.

## Shared code (leader-owned, import it, do not copy it)

| File | Gives you |
|---|---|
| `shared/env.ts` | Loads `.env` (also from a worktree). `env()`, `requireEnv()`. Import it first in every entry file. |
| `shared/keenable.ts` | `search(query, {asOf?, maxResults?})`, `fetchPages(urls, {maxChars?})`, `timeMachineStatus()`. Cached, rate limited, retries. |
| `shared/llm.ts` | `askJson<T>({system?, prompt, model?})`, `askText()`. Cached, 12 at a time (`LLM_CONCURRENCY`). |
| `shared/domains.ts` | `domainOf(url)`, `sameSite(a, b)`. The only way to turn a URL into a source. |
| `shared/cache.ts` | `cached()`, `limiter()`, `readJson()`, `writeJson()` under `data/` (gitignored). |

`search()` with `asOf` uses Keenable Time Machine. If the key lacks the feature it falls back to
a normal search with `published_before` and returns `method: 'published-before'`. Every caller
keeps the method and the UI shows it.

## Sector functions

Each sector exports exactly these from its `index.ts`. `src/main.ts` calls nothing else.

| Sector | Folder | Interface | Functions |
|---|---|---|---|
| Simulation | `src/sim/` | `SimApi` | `buildProfile`, `generateQueries`, `runSimulation`, `simulateDecisions`; plus `watchCategory`, `monitorResults` from `src/sim/monitors.ts` |
| Ranking | `src/rank/` | `RankApi` | `rankSources`, `computeFocus` |
| CREEM | `src/creem/` | `CreemApi` | `status`, `sendInvites`, `listInvites`, `getSales`, `createTestCheckout`, `draftOutreach`, `createSubscriptionCheckout` |
| UI | `src/web/public/` | static files | Served at `/`. No build step, no CDN at run time. |

## Endpoints

JSON over HTTP on port 3000. Errors are `{ "error": string }` with a 4xx or 5xx status.

| Method and path | Body | Returns |
|---|---|---|
| `GET /api/health` | | `{ ok, keenable: {key, timeMachine}, llm, creem: CreemStatus, inviteInbox, affiliateMode }` |
| `GET /api/analyses` | | `AnalysisSummary[]`, newest first |
| `POST /api/analyses` | `{ product: ProductInput, options?: AnalysisOptions }` | `201 { id }`. The run continues in the background. |
| `GET /api/analyses/:id` | | `Analysis`. Poll it once a second while `status` is not `done` or `error`. Once a ranking exists it carries `opportunity` (v8), computed on each request. |
| `POST /api/analyses/:id/invites` | `{ domains: string[] }` | `InviteResult[]`. In demo mode (default) nothing is sent: the records are test data with `source: 'demo'`. With `AFFILIATE_MODE=creem` it sends CREEM invitations to aliases of `INVITE_INBOX`. |
| `POST /api/analyses/:id/sync-sales` | | `{ invites, sales, focus, ranking }`. In demo mode the sales are test data made by the app (`source: 'demo'`, `testData: true`); otherwise read from CREEM. Then re-ranks with sales and computes the focus. |
| `POST /api/analyses/:id/decide` | | `{ ok, decisions }`. Adds simulated purchases to a stored simulation, then ranks again. A new analysis does this by itself. |
| `POST /api/analyses/:id/history` | `{ dates?: number }` (default 5) | `202 { dates }`. Simulated purchases on that many earlier dates, in the background, stored in `analysis.history`. |
| `POST /api/analyses/:id/rerank` | | `{ ok, sources }`. Ranks the stored simulation again with the current code. No new searches. |
| `POST /api/analyses/:id/rerun` | | `201 { id }` of the next round, steered by the parent's `focus`. |
| `POST /api/analyses/:id/watch` | | `Watch`. Creates or reuses one Keenable monitor for the category and returns the new pages it found. Call it again to refresh. Also stored as `analysis.watch`. |
| `POST /api/analyses/:id/outreach` | `{ domain }` | `Outreach`. Drafts the personal message for that source. |
| `POST /api/creem/subscribe-checkout` | | `{ checkoutUrl, mode }` for our own subscription. |
| `GET /api/creem/status` | | `CreemStatus` |
| `POST /api/creem/test-checkout` | `{ affiliateCode }` | `{ checkoutUrl, mode }` |

## Rules that bind every sector

- Show only real results. No invented sources, numbers or sales. An empty result is shown as empty.
- CREEM runs in test mode. Everything that comes from it carries `testData: true` and the UI labels it.
- CREEM's affiliate program exists in live mode only. So the demo runs in **demo affiliate mode**: invitations and sales are test data made by `shared/demo-affiliates.ts`, carry `source: 'demo'`, and the UI says in plain words that no invitation was sent, no sale happened and CREEM did not report these numbers. The CREEM affiliate code stays and is used with `AFFILIATE_MODE=creem`. The subscription checkout is a real CREEM test-mode checkout.
- Invitations go only to aliases of `INVITE_INBOX`. A source's real contact is displayed, never mailed.
- Affiliate relationships are disclosed. No text suggests hiding a commission.
- Unit tests make no network calls. Scripts that hit real APIs go in `src/<part>/scripts/`.

## Changelog

- v12: purchases over time. `POST /api/analyses/:id/history { dates? }` runs the buying agent on earlier simulated dates (background, `202 { dates }`) into `Analysis.history`. New type `PurchaseRates`; `Opportunity.bought.basis` (the pooled rates behind `withAffiliates`, once 50 purchases exist) and `Opportunity.timeline` (found, considered and bought per date). Additions only.
- v11: `Opportunity.bought.withAffiliates`: the estimate with all proposed affiliates on board (considered rises by the searches the affiliates add, bought at today's rate when considered). Additions only.
- v10: `Opportunity.bought` gains `considered`, `consideredShare` and `optimal` (the best case: found in every purchase, bought at today's rate when considered). Additions only.
- v9: `ProductInput.ownedDomains` (optional): further domains the customer controls, such as a former brand's site. `src/main.ts` adds them to `profile.ownedDomains` after profiling. Additions only.
- v8: headline numbers. New type `Opportunity`; `GET /api/analyses/:id` adds `opportunity` (result shares by class, searches found now and with the proposed affiliates, purchases won and reachable, best affiliates with the reach each adds) when a ranking exists. Computed by `shared/opportunity.ts`, not stored. Additions only.
- v7: demo affiliate mode. New type `DataSource`; `InviteResult.source`, `AffiliateSales.source`, `Analysis.affiliateMode`, `affiliateMode` in health. `invites` and `sync-sales` return labelled test data unless `AFFILIATE_MODE=creem`.
- v6: simulated purchases are live: every new analysis fills `simulation.decisions`, `metrics.citedIn`, `visibility.purchases` and the `influence` factor. New endpoint `POST /api/analyses/:id/decide` for stored analyses.
- v5: `POST /api/analyses/:id/outreach` and `POST /api/creem/subscribe-checkout` are live. New endpoint `POST /api/analyses/:id/rerank`.
- v4: simulated purchases. New type `AgentDecision`; `Simulation.decisions`, `SimApi.simulateDecisions`, `SourceMetrics.citedIn`, `Visibility.purchases`, score factor `influence`. All optional; additions only.
- v3: `Outreach` type, `CreemApi.draftOutreach`, `CreemApi.createSubscriptionCheckout`, endpoints `POST /api/analyses/:id/outreach` and `POST /api/creem/subscribe-checkout`. Additions only.
- v2: Keenable Monitors. New types `Watch`, `WatchPage`; `Analysis.watch`; endpoint `POST /api/analyses/:id/watch`. `keenable` SDK added. Nothing removed or changed.
- v1: first full contract: types, shared code, sector functions, endpoints.
- v0: empty template
