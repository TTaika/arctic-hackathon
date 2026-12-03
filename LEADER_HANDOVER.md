# Leader handover

Updated by the leader after every merge, contract change or new blocker. A new leader session reads this first.

- Updated: 2026-12-03T14:51+02:00
- Contract version: v1
- Last merge: main 108fa8d. Merged: hub-sim-manager 7c946f3, hub-creem-manager 4614f33, hub-rank-manager 032cb41, wallinelias-manager 6513d99 (early, before its [done]). Check passes (136 tests).
- Smoke test: pass, full pipeline on real APIs (12 searches, 29 sources, offers with reasons).
- Not yet merged: nothing reported. Work in flight below.
- Open blockers: none. INVITE_INBOX missing from .env, so no CREEM invitation has been sent or tested. Human must also create the affiliate program in the CREEM test dashboard.
- In progress right now:
  - hub-rank-manager: task 113, three ranking-quality fixes (unlisted competitors classed as independent, one-off sources scoring too high, tiers never gold). Target 15:15.
  - hub-sim-manager: Keenable Monitors module (src/sim/monitors.ts) on the keenable SDK; wants me to run its real script. Wire as contract v2 only if time allows.
  - wallinelias-manager: UI polish; sent 5 real-data findings (message 116).
  - hub-creem-manager: idle until INVITE_INBOX exists; then run `npx tsx src/creem/scripts/invite-demo.ts example.org` twice and send it the output.
- Dev server: `npx tsx src/main.ts` on port 3000. Analyses on disk in data/analyses: fed32df7 Plausible (done), 04f347fa Tally, 84198036 SavvyCal (demo product candidates).
- Next step: read the Tally and SavvyCal results, propose a demo product to the human; merge rank fixes; rerun the chosen product; rehearse.
- Human decisions: one CREEM program, tier is advice only; invitations only to INVITE_INBOX aliases; demo product still open (human confirms).
- Note: headless agents cannot run `npx tsx`; leader runs real scripts on request. Playwright MCP has no Chrome; use `chromium --headless=new --screenshot` for UI checks.
