# Leader handover

Updated by the leader after every merge, contract change or new blocker. A new leader session reads this first.

- Updated: 2026-12-03T16:22+02:00
- Deadline: 17:30. Freeze was sent 15:44; the human has since asked for changes, which override it (below). Managers take bug fixes only.
- PLAN (human, 15:25): no live CREEM invite and sale loop; CREEM's affiliate program is live-mode only. Invitations and sales are labelled test data made by the app (shared/demo-affiliates.ts, default; AFFILIATE_MODE=creem keeps the real path). The Subscribe button is a real CREEM test-mode checkout.
- DEMO PRODUCT (human: "a simple tool that an AI agent would need", then "do one analysis for CREEM"): CREEM, analysis 2f7e4991 (24 dates, 576 searches; 196 independent, 7 offers: 2 silver, 5 bronze; agent chose CREEM most often, 5 of 18). Human has not yet confirmed CREEM over Verda. Others finished, same day: Verda 663cfa79 (datacrunch.io, its former site, counted as owned: found 24 %, up to 40 % with 7 affiliates, 2 gold; the earlier Verda run f0e90469 counts datacrunch.io as a competitor, do not show); Carrd c6759f93 (has test invites and sales from QA); SavvyCal 296165f2, 84198036 (+ round 2 aad447d1). Weak, do not show: UptimeRobot 9ff793df, Firecrawl cba283ea, AgentMail 94fb2dfe, SavvyCal round 2 6dc8311a.
- UI (human 15:50 and 15:58): the page opens on three things only (what agents read, how many more could find or buy, best affiliates) from `analysis.opportunity` (shared/opportunity.ts, contract v8); everything else is behind "Show details" (`?details=1`). Human chose: nothing else on the main page.
- UI (human 16:13), DONE, merged 6a09d16: caption removed from the main page (kept inside the research area), buy card with today vs optimal (contract v10: `bought.considered`, `bought.optimal`), top 3 affiliates + "Show more", "Draft message & send" popup (drafts via outreach, Send creates labelled test invitations), bottom button "Research & sources". Browser test on Verda 663cfa79 passed at 1440 and 1024 px, no console errors; at 390 px the main page scrolls sideways (not fixed: the demo runs on a laptop). The test left 3 test invitations on 663cfa79.
- Keenable analysis 3765dbaf (human asked 16:15): found in 9 % of searches, agent chose it in 8 of 20 purchases (most), only 1 affiliate offer: the independent sources there are directories, framework docs and forums. Human decides the demo product at the end; do not rewrite docs/demo-script.md (now written for CREEM) before that.
- OPEN: task 244 to hub-creem-manager (outreach draft says "I work on Verda, Verda is a ..."). After merging it, restart the server and re-draft the top-3 messages of the demo analysis so the popup opens at once.
- Contract v9: `ProductInput.ownedDomains` (extra owned domains, e.g. a former brand's site), merged into the profile in src/main.ts.
- Contract version: v10 (Opportunity.bought: considered, optimal). All wired in src/main.ts.
- Last merge: main 6a09d16 (pushed): UI 2b17e24. Check passes (258 tests).
- Smoke test: passed at 6a09d16.
- Not yet merged: nothing. Open blockers: none. In progress: nothing.
- QA: 9-step browser click-through of the simple page and the details on Carrd (1440x900) passed, no console errors or failed requests. Loading test sales took 102 s while four analyses ran: do not start an analysis during the demo. Screenshots: scratchpad/qa2/.
- Known leftovers, not being fixed: quo.com (a business-phone vendor's blog) is independent with a silver offer in the demo run; softwarefinder.com has no offer; propicked.com and prospeo.io are absent on the last 2 dates and keep their offers (the rule is 3). The heatmap's "top 15" is by appearances, the ranked table by score.
- Demo script: docs/demo-script.md.
- Dev server: `npx tsx src/main.ts` on port 3000; restart with `kill $(lsof -ti tcp:3000)` then start in background. Do not restart while an analysis runs.
- Managers still running (idle, for bug fixes): hub-sim-manager, hub-rank-manager, hub-creem-manager; wallinelias-manager on the remote machine. Stop the hub ones with team.mjs stop --all when the human says the demo is over.
- Keenable monitors on the human's account: mon_8515b08b1684446483798486, mon_1f33b9534cf84063b5eb00ea (human told; delete after the demo if wanted).
- Notes: headless agents cannot run `npx tsx`; leader runs real scripts on request. UI checks: `chromium --headless=new --screenshot`. A push can be refused by a worker's file reservation: message the manager, do not bypass.
