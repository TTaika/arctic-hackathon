# Leader handover

Updated by the leader after every merge, contract change or new blocker. A new leader session reads this first.

- Updated: 2026-12-03T15:15+02:00
- Deadline: 17:30. Freeze planned 16:45. Human said: launch more agents if needed.
- Contract version: v6. Everything in it is wired in src/main.ts.
- Last merge: main 8ab7adf (pushed). Merged rank 954aecd (influence is a capped bonus of up to 15 points) and creem 16124fc (plain error for the missing affiliate program). Check passes (227 tests).
- Smoke test: passed at 0f7c6fb, full pipeline on real APIs including simulated purchases. Not rerun at 8ab7adf (ranking-only change).
- Not yet merged: nothing reported.
- Open blockers: the CREEM test store has no affiliate program (human must create it in the dashboard, Affiliate Hub). INVITE_INBOX is set.
- In progress right now:
  - hub-rank-manager: task 186, purchases summary must count per vendor domain (Cal.com is split into 3 rows, so the summary wrongly says SavvyCal was chosen most often; real count Cal.com 5, SavvyCal 4).
  - hub-sim-manager, hub-creem-manager, wallinelias-manager: idle, nothing asked.
- Verified for real: Time Machine sim, ranking, monitors, outreach draft, subscription checkout, simulated purchases, influence bonus (SavvyCal reranked: smbguide.com 56 gold, 22 offers: 2 gold, 7 silver, 13 bronze), missing-program error through POST .../invites.
- NOT verified: a successful CREEM invite, duplicate invite, accepted affiliate, test sale, sync-sales with data, rerun (round 2) with a real focus.
- Unexplained, small: elancemind.com was 46 and gold in the rerank before decisions existed, now 43 and silver with citedIn 0. Ranking code changed in between (vendor demotion from page reading), so it may not be the influence change. Ask the rank manager only if it matters for the demo.
- Dev server: `npx tsx src/main.ts` on port 3000; restart with `kill $(lsof -ti tcp:3000)` then start in background. Analyses: fed32df7 Plausible, 04f347fa Tally, 84198036 SavvyCal (has decisions, reranked at 8ab7adf, holds one failed invite for smbguide.com).
- Demo product: recommended SavvyCal; waiting for the human's go. Then run it fresh with months=24.
- Keenable monitors on the human's account: mon_8515b08b1684446483798486, mon_1f33b9534cf84063b5eb00ea (human told).
- Human decisions: one CREEM program, tier is advice only; invitations only to INVITE_INBOX aliases.
- Notes: headless agents cannot run `npx tsx`; leader runs real scripts on request. UI checks: `chromium --headless=new --screenshot`. A push can be refused by a worker's file reservation: message the manager, do not bypass.
