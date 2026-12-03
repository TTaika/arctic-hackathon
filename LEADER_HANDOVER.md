# Leader handover

Updated by the leader after every merge, contract change or new blocker. A new leader session reads this first.

- Updated: 2026-12-03T15:40+02:00
- Deadline: 17:30. Freeze 16:45.
- PLAN (human, 15:25): no live CREEM invite and sale loop; CREEM's affiliate program is live-mode only. Invitations and sales are labelled test data made by the app (shared/demo-affiliates.ts, default; AFFILIATE_MODE=creem keeps the real path). Keep the Subscribe button (real CREEM test-mode checkout). Polish the core demo on SavvyCal. Human also said: use more agents if it is faster.
- Demo product: SavvyCal. Demo analysis: 296165f2 (24 dates, 576 searches; reranked at de23b6e: 205 independent, 10 offers: 1 gold, 5 silver, 4 bronze; clean, no invites or sales stored). Fallback: 84198036 (12 dates) with test invites, test sales and a fresh focus; its round 2 made with the brand cap: aad447d1. Do NOT show 6dc8311a (round 2 made before the cap, 11 brand queries).
- Contract version: v7. All wired in src/main.ts.
- Last merge: main de23b6e (pushed). Merged rank b06b016 + 04a60aa (test-data wording; recency in persistence; no offer when absent on the last 3 dates; turnover note; focus ignores brand), sim 83259e4 (brand queries capped at 15 %), UI cbc16f8 + b1db2fa (v7 labels, heatmap at 24 dates, "with an offer" default, ranking notes). Check passes (248 tests).
- Smoke test: passed at de23b6e (15:38).
- Not yet merged: nothing reported.
- Open blockers: none.
- In progress right now:
  - wallinelias-manager: task 224, focus "Based on" line shows euros while the table shows US$. Target 16:00.
  - QA subagent (mine, sonnet): browser click path on the Tally analysis 04f347fa; report pending. It may show one failed step because I restarted the server at 15:37 while it ran.
  - hub-rank-manager, hub-sim-manager, hub-creem-manager: done, told to stop workers.
- Before the freeze: read the QA report and send bug tasks to owners; merge UI 224; screenshot the demo run once more; send [freeze] at 16:45; then done.mjs when main is final.
- Verified for real: everything on the demo path except a human click-through in a browser (QA subagent is doing it).
- Known leftovers, not being fixed: quo.com is independent with a silver offer in the demo run (a business-phone vendor's blog); softwarefinder.com is #2 without an offer; propicked.com and prospeo.io are absent on the last 2 dates and keep their offers (the rule is 3).
- Demo script: docs/demo-script.md (numbers match the reranked demo run).
- Dev server: `npx tsx src/main.ts` on port 3000; restart with `kill $(lsof -ti tcp:3000)` then start in background. Do not restart while an analysis runs.
- Keenable monitors on the human's account: mon_8515b08b1684446483798486, mon_1f33b9534cf84063b5eb00ea (human told).
- Notes: headless agents cannot run `npx tsx`; leader runs real scripts on request. UI checks: `chromium --headless=new --screenshot`. A push can be refused by a worker's file reservation: message the manager, do not bypass.
