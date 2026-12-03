# Leader handover

Updated by the leader after every merge, contract change or new blocker. A new leader session reads this first.

- Updated: 2026-12-03T15:31+02:00
- Deadline: 17:30. Freeze 16:45.
- CHANGE OF PLAN (human, 15:25): CREEM's affiliate program exists in live mode only. No live invite and sale loop in the demo. Keep the CREEM code and tests; stop work on the affiliate loop. Invitations and sales are shown as clearly labelled test data. Keep the real test-mode checkout (Subscribe, no affiliate code). Polish the core demo with SavvyCal.
- Demo product: SavvyCal (human's go, 15:22). Demo analysis: 296165f2 (24 dates, 576 searches, 546 sources). Fallback: 84198036 (12 dates) with test invites and sales loaded, and its round 2: 6dc8311a.
- Contract version: v7 (demo affiliate mode: shared/demo-affiliates.ts, AFFILIATE_MODE=creem for the real path). All wired in src/main.ts.
- Last merge: main 32f2b2d; own commits since: e9496d3 (v7), demo script + health fix. Check passes (235 tests).
- Smoke test: passed at 32f2b2d. Rerun after the next ranking merge and before the freeze.
- Not yet merged: nothing reported.
- Open blockers: none.
- In progress right now:
  - hub-rank-manager: task 195 (recency in persistence; sources absent on the last 3 dates get no offer; a note when many sources turn over at one date) + wording fix from 193 ("CREEM test data" must read "test data, not a real sale" for source demo). Target 15:50.
  - wallinelias-manager: v7 labels (message 193), then polish list (message 197): heatmap at 24 dates, "with an offer" default filter, ranking notes, decision chip counts. Target 16:10.
  - hub-creem-manager, hub-sim-manager: stopped / idle.
- After the rank merge: restart server, `POST /api/analyses/296165f2/rerank`, check that no source absent on the last 3 dates has an offer, screenshot, rerun smoke. Then send [freeze] at 16:45.
- Verified for real: Time Machine sim (24 dates), ranking, monitors, outreach draft, subscription checkout, simulated purchases, demo invites + demo sales + re-rank + computeFocus (on 84198036). Round 2 (rerun with focus) running as 6dc8311a: check that it finished and that its queries follow the focus.
- Known: in the 24-date run many sources stop appearing around Apr-May 2026 and others start; results differ month to month and captures go back to 2016, so it is real API data, cause unknown. Do not claim a cause.
- Demo script: docs/demo-script.md.
- Dev server: `npx tsx src/main.ts` on port 3000; restart with `kill $(lsof -ti tcp:3000)` then start in background. Do not restart while an analysis runs.
- Keenable monitors on the human's account: mon_8515b08b1684446483798486, mon_1f33b9534cf84063b5eb00ea (human told).
- Notes: headless agents cannot run `npx tsx`; leader runs real scripts on request. UI checks: `chromium --headless=new --screenshot`. A push can be refused by a worker's file reservation: message the manager, do not bypass.
