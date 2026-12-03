# Leader handover

Updated by the leader after every merge, contract change or new blocker. A new leader session reads this first.

- Updated: 2026-12-03T15:00+02:00
- Deadline: 17:30 (human, 14:57). Freeze planned 16:45. Human said: launch more agents if needed.
- Contract version: v4 (types only for v3 and v4; endpoints for outreach, subscribe-checkout and decisions are NOT wired in src/main.ts yet).
- Last merge: main 0781499. All four sectors merged; UI complete incl. "Keep watching" (v2). Check passes (149 tests).
- Smoke test: passed at 108fa8d (full pipeline on real APIs). Rerun after the next sector merge.
- Not yet merged: nothing reported.
- Open blockers: none. INVITE_INBOX missing from .env and the CREEM affiliate program not created: no invitation sent or tested yet (human).
- In progress right now:
  - hub-rank-manager: tasks 113 + 141 (vendors out, one-offs discounted, gold tier, mirrors not owned), then 147 (influence factor, Visibility.purchases).
  - hub-sim-manager: task 146, `simulateDecisions` (agent reads top results and buys). I run its real script, then call it in main.ts after runSimulation.
  - hub-creem-manager: task 144, `draftOutreach` + `createSubscriptionCheckout`. Then I wire the two endpoints.
  - wallinelias-manager: message 148, three UI additions on the mock (draft message, subscribe button, "What the agent bought").
- Dev server: `npx tsx src/main.ts` on port 3000 (restart to pick up main.ts changes; do not pkill by pattern from the same shell). Analyses in data/analyses: fed32df7 Plausible, 04f347fa Tally, 84198036 SavvyCal.
- Demo product: I recommended SavvyCal (own pages in 22 % of searches); waiting for the human's go. Then run it with months=24.
- Keenable monitors created on the human's account: mon_8515b08b1684446483798486 and mon_1f33b9534cf84063b5eb00ea (Plausible category, daily). Human told about the first.
- Human decisions: one CREEM program, tier is advice only; invitations only to INVITE_INBOX aliases.
- Notes: headless agents cannot run `npx tsx`; leader runs real scripts on request. UI checks: `chromium --headless=new --screenshot`. A push can be refused by a worker's file reservation: message the manager, do not bypass.
