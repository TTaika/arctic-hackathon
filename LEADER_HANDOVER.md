# Leader handover

Updated by the leader after every merge, contract change or new blocker. A new leader session reads this first.

- Updated: 2026-12-03T15:09+02:00
- Deadline: 17:30. Freeze planned 16:45. Human said: launch more agents if needed.
- Contract version: v6. Everything in it is wired in src/main.ts.
- Last merge: main 24082bd (pushed). Merged sim ba6863a (simulateDecisions), rank e98d5ce (influence, purchases, quality fixes), UI 11297e7 (outreach, subscribe, "What the agent bought"), creem 8d75a2a (draftOutreach, createSubscriptionCheckout). Check passes (223 tests).
- Smoke test: last passed at 108fa8d. RERUN IT after the next merge (pipeline now includes simulateDecisions).
- Not yet merged: nothing reported.
- Open blockers: the CREEM test store has no affiliate program (human must create it in the dashboard). A real invite returned 404 "Create a program first". INVITE_INBOX is set.
- In progress right now:
  - hub-rank-manager: task 184, make `influence` a capped bonus (it got weight 0.23 and dragged all scores down; no gold left on SavvyCal).
  - hub-creem-manager: plain-language error for the missing-program 404 (message 179).
  - wallinelias-manager: checks "What the agent bought" on real data.
  - hub-sim-manager: idle.
- Verified for real: Time Machine sim (288/288), ranking, monitors, outreach draft, subscription checkout, simulated purchases (SavvyCal: 22 decisions, considered 6/19, chosen 4/19).
- NOT verified: a successful CREEM invite, duplicate invite, accepted affiliate, test sale, sync-sales with data, rerun (round 2) with a real focus.
- Dev server: `npx tsx src/main.ts` on port 3000; restart with `kill $(lsof -ti tcp:3000)` then start in background. Analyses: fed32df7 Plausible, 04f347fa Tally, 84198036 SavvyCal (has decisions).
- Demo product: recommended SavvyCal; waiting for the human's go. Then run it fresh with months=24, after task 184 is merged.
- Keenable monitors on the human's account: mon_8515b08b1684446483798486, mon_1f33b9534cf84063b5eb00ea (human told).
- Human decisions: one CREEM program, tier is advice only; invitations only to INVITE_INBOX aliases.
- Notes: headless agents cannot run `npx tsx`; leader runs real scripts on request. UI checks: `chromium --headless=new --screenshot`. A push can be refused by a worker's file reservation: message the manager, do not bypass.
