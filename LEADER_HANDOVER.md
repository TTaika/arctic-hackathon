# Leader handover

Updated by the leader after every merge, contract change or new blocker. A new leader session reads this first.

- Updated: 2026-12-03T14:36+02:00
- Contract version: v1
- Last merge: docs/keenable-notes into main (docs only). No sector branch merged yet.
- Smoke test: pass for health and UI; the analysis part is skipped until ANTHROPIC_API_KEY is in .env and sectors are merged.
- Not yet merged: agent/hub-sim-manager, agent/hub-rank-manager, agent/hub-creem-manager, origin/agent/wallinelias-manager: all just tasked.
- Open blockers: .env lacks CREEM_API_KEY, ANTHROPIC_API_KEY, INVITE_INBOX (human is adding them).
- In progress right now: managers build their sectors against contract v1. Plan and schedule: PLAN.md.
- Next step: merge sim and rank at about 15:30, run `npm run smoke`, then propose a demo product to the human with real data.
- Human decisions: one CREEM program, tier is advice only; invitations only to INVITE_INBOX aliases; demo product still open (human confirms).
- Verified: Keenable Time Machine works on our key (`npx tsx smoke/keenable-probe.ts`).
