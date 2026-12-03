# Leader handover

Updated by the leader after every merge, contract change or new blocker. A new leader session reads this first.

- Updated: 2026-12-03T14:45+02:00
- Contract version: v1
- Last merge: 76e78f6 on main, merged agent/hub-sim-manager (004f981). Check passes (40 tests).
- Smoke test: not rerun since the merge; the analysis part needs the ranking sector (still a stub on main).
- Not yet merged: agent/hub-rank-manager (building), agent/hub-creem-manager (building), origin/agent/wallinelias-manager (UI, tasked 14:36, has pushed).
- Open blockers: none. INVITE_INBOX is still missing from .env (invitations cannot be sent without it).
- In progress right now: rank and creem sectors build; sim sector builds a Keenable Monitors module (src/sim/monitors.ts), to be wired as contract v2 if time allows.
- Next step: merge rank when it reports [done], run `npm run smoke`, then propose a demo product to the human with real data.
- Human decisions: one CREEM program, tier is advice only; invitations only to INVITE_INBOX aliases; demo product still open (human confirms).
- Verified: Time Machine works. Real Plausible simulation from main: 288 of 288 searches, 66.5 s (data/runs/plausible-sim.md, data/sim-runs/*.json; data/ is gitignored).
- Note: headless agents cannot run `npx tsx`; a rule refused adding npm scripts for it. Leader runs real scripts on request.
