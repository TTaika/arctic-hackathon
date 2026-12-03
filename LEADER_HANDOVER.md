# Leader handover

Updated by the leader after every merge, contract change or new blocker. A new leader session reads this first.

- Updated: 2026-12-03T15:22+02:00
- Deadline: 17:30. Freeze planned 16:45. Human said: launch more agents if needed.
- Contract version: v6. Everything in it is wired in src/main.ts.
- Last merge: main 32f2b2d (pushed). Merged rank 77b1f8b (purchases counted per vendor domain) and 2ebc164 (explicit vendor rules, no offer without recommending products). Check passes (232 tests).
- Smoke test: passed at 0f7c6fb, full pipeline on real APIs including simulated purchases. Not rerun since (three ranking-only merges). Rerun before the freeze.
- Not yet merged: nothing reported.
- Open blockers: the CREEM test store has no affiliate program (human must create it in the dashboard, Affiliate Hub). INVITE_INBOX is set.
- In progress right now: nothing. All four managers are idle; ranking rules are closed for the demo (told hub-rank-manager).
- Verified for real: Time Machine sim, ranking, monitors, outreach draft, subscription checkout, simulated purchases, influence bonus, per-vendor purchases, vendor rules, missing-program error through POST .../invites.
- SavvyCal (84198036) reranked at 32f2b2d: 188 independent, 20 offers (2 gold, 6 silver, 12 bronze); smbguide.com 56 gold; purchases Cal.com 5, SavvyCal 4. A rerank with a changed classifier prompt takes about 2 minutes.
- Known leftovers, not being fixed: prospeo.io is kind review-site, not vendor; due.com is classed independent ("personal essay") though it is a finance company blog, no offer.
- NOT verified: a successful CREEM invite, duplicate invite, accepted affiliate, test sale, sync-sales with data, rerun (round 2) with a real focus.
- Dev server: `npx tsx src/main.ts` on port 3000; restart with `kill $(lsof -ti tcp:3000)` then start in background. Analyses: fed32df7 Plausible, 04f347fa Tally (both ranked with older code; rerank before showing), 84198036 SavvyCal (holds one failed invite for smbguide.com).
- Demo product: recommended SavvyCal; waiting for the human's go. Then run it fresh with months=24.
- Keenable monitors on the human's account: mon_8515b08b1684446483798486, mon_1f33b9534cf84063b5eb00ea (human told).
- Human decisions: one CREEM program, tier is advice only; invitations only to INVITE_INBOX aliases.
- Notes: headless agents cannot run `npx tsx`; leader runs real scripts on request. UI checks: `chromium --headless=new --screenshot`. A push can be refused by a worker's file reservation: message the manager, do not bypass.
