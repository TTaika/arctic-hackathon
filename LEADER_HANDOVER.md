# Leader handover

Updated by the leader after every merge, contract change or new blocker. A new leader session reads this first.

- Updated: 2026-12-03T15:44+02:00
- Deadline: 17:30. FREEZE sent 15:44 (early: all planned work is merged). Only bug fixes on the demo path from now on.
- PLAN (human, 15:25): no live CREEM invite and sale loop; CREEM's affiliate program is live-mode only. Invitations and sales are labelled test data made by the app (shared/demo-affiliates.ts, default; AFFILIATE_MODE=creem keeps the real path). The Subscribe button is a real CREEM test-mode checkout.
- Demo product: SavvyCal. Demo analysis: 296165f2 (24 dates, 576 searches; 205 independent, 10 offers: 1 gold, 5 silver, 4 bronze; no invites or sales stored, so those steps can be done live). Fallback: 84198036 (12 dates) with test invites, test sales and focus; its round 2: aad447d1. Do NOT show 6dc8311a (round 2 made before the brand cap). Tally 04f347fa has test invites and sales from the QA run.
- Contract version: v7. All wired in src/main.ts.
- Last merge: main 5cc883a (pushed): UI 9e757ca, focus line uses the sale's currency. Check passes (248 tests).
- Smoke test: passed at 5cc883a.
- Not yet merged: nothing. Open blockers: none. In progress: nothing.
- QA: a browser click-through of the demo path on real data (Tally, 1440x900) passed all 7 steps with no console errors or failed requests: expand a source, select three, draft message, create test invitations, load test sales, Subscribe (real CREEM test checkout URL). Screenshots: scratchpad/qa/.
- Known leftovers, not being fixed: quo.com (a business-phone vendor's blog) is independent with a silver offer in the demo run; softwarefinder.com has no offer; propicked.com and prospeo.io are absent on the last 2 dates and keep their offers (the rule is 3). The heatmap's "top 15" is by appearances, the ranked table by score.
- Demo script: docs/demo-script.md.
- Dev server: `npx tsx src/main.ts` on port 3000; restart with `kill $(lsof -ti tcp:3000)` then start in background. Do not restart while an analysis runs.
- Managers still running (idle, for bug fixes): hub-sim-manager, hub-rank-manager, hub-creem-manager; wallinelias-manager on the remote machine. Stop the hub ones with team.mjs stop --all when the human says the demo is over.
- Keenable monitors on the human's account: mon_8515b08b1684446483798486, mon_1f33b9534cf84063b5eb00ea (human told; delete after the demo if wanted).
- Notes: headless agents cannot run `npx tsx`; leader runs real scripts on request. UI checks: `chromium --headless=new --screenshot`. A push can be refused by a worker's file reservation: message the manager, do not bypass.
