# Leader handover

Updated by the leader after every merge, contract change or new blocker. A new leader session reads this first.

- Updated: 2026-12-03T15:57+02:00
- Deadline: 17:30. Freeze was sent 15:44; at 15:45 the human asked for two more things, which override it (below).
- PLAN (human, 15:25): no live CREEM invite and sale loop; CREEM's affiliate program is live-mode only. Invitations and sales are labelled test data made by the app (shared/demo-affiliates.ts, default; AFFILIATE_MODE=creem keeps the real path). The Subscribe button is a real CREEM test-mode checkout.
- HUMAN 15:45: demo product should be something simple that an agent would buy. Leader ran Carrd (c6759f93) and UptimeRobot (9ff793df), 24 dates each. Carrd is the demo product now (leader's pick, human not yet confirmed): 291 independent, 14 offers (2 gold, 4 silver, 8 bronze), agent chose Carrd most often (3 of 20). UptimeRobot is weak (1 offer): do not show. Fallback: SavvyCal 296165f2 (24 dates, clean), 84198036 (12 dates, with test invites, sales, focus) and its round 2 aad447d1. Do NOT show 6dc8311a.
- HUMAN 15:50: show at the top of the page the share of results that are own / partner-able / competitors, how many more agents could find or buy the product (percentages), and the best affiliates. DONE: `shared/opportunity.ts` (contract v8, `analysis.opportunity`, counted on each GET) and the UI section "At a glance" (merged f5e7698, checked by screenshot on Carrd, SavvyCal and Tally). IN PROGRESS: a wording fix for the "Best affiliates" rows (message 231 to wallinelias-manager): merge when [done] arrives; the page is demo-ready without it.
- Contract version: v8. All wired in src/main.ts.
- Last merge: main f5e7698 (pushed): UI 8738d7d, At a glance section. Check passes (253 tests).
- Smoke test: passed at f5e7698 (now also checks the headline numbers).
- Not yet merged: nothing. Open blockers: none. In progress: nothing.
- QA: a browser click-through of the demo path on real data (Tally, 1440x900) passed all 7 steps with no console errors or failed requests: expand a source, select three, draft message, create test invitations, load test sales, Subscribe (real CREEM test checkout URL). Screenshots: scratchpad/qa/.
- Known leftovers, not being fixed: quo.com (a business-phone vendor's blog) is independent with a silver offer in the demo run; softwarefinder.com has no offer; propicked.com and prospeo.io are absent on the last 2 dates and keep their offers (the rule is 3). The heatmap's "top 15" is by appearances, the ranked table by score.
- Demo script: docs/demo-script.md.
- Dev server: `npx tsx src/main.ts` on port 3000; restart with `kill $(lsof -ti tcp:3000)` then start in background. Do not restart while an analysis runs.
- Managers still running (idle, for bug fixes): hub-sim-manager, hub-rank-manager, hub-creem-manager; wallinelias-manager on the remote machine. Stop the hub ones with team.mjs stop --all when the human says the demo is over.
- Keenable monitors on the human's account: mon_8515b08b1684446483798486, mon_1f33b9534cf84063b5eb00ea (human told; delete after the demo if wanted).
- Notes: headless agents cannot run `npx tsx`; leader runs real scripts on request. UI checks: `chromium --headless=new --screenshot`. A push can be refused by a worker's file reservation: message the manager, do not bypass.
