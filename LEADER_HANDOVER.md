# Leader handover

Updated by the leader after every merge, contract change or new blocker. A new leader session reads this first.

- Updated: 2026-12-03T16:14+02:00
- Deadline: 17:30. Freeze was sent 15:44; the human has since asked for changes, which override it (below). Managers take bug fixes only.
- PLAN (human, 15:25): no live CREEM invite and sale loop; CREEM's affiliate program is live-mode only. Invitations and sales are labelled test data made by the app (shared/demo-affiliates.ts, default; AFFILIATE_MODE=creem keeps the real path). The Subscribe button is a real CREEM test-mode checkout.
- DEMO PRODUCT (human: "a simple tool that an AI agent would need", then "do one analysis for CREEM"): CREEM, analysis 2f7e4991 (24 dates, 576 searches; 196 independent, 7 offers: 2 silver, 5 bronze; agent chose CREEM most often, 5 of 18). Human has not yet confirmed CREEM over Verda. Others finished, same day: Verda 663cfa79 (datacrunch.io, its former site, counted as owned: found 24 %, up to 40 % with 7 affiliates, 2 gold; the earlier Verda run f0e90469 counts datacrunch.io as a competitor, do not show); Carrd c6759f93 (has test invites and sales from QA); SavvyCal 296165f2, 84198036 (+ round 2 aad447d1). Weak, do not show: UptimeRobot 9ff793df, Firecrawl cba283ea, AgentMail 94fb2dfe, SavvyCal round 2 6dc8311a.
- UI (human 15:50 and 15:58): the page opens on three things only (what agents read, how many more could find or buy, best affiliates) from `analysis.opportunity` (shared/opportunity.ts, contract v8); everything else is behind "Show details" (`?details=1`). Human chose: nothing else on the main page.
- IN PROGRESS (human 16:13, message 242 to wallinelias-manager, due 16:35): remove the upper-bound caption from the main page, buy card with today vs optimal, top 3 affiliates + Show more, "Draft message & send" popup (drafts via outreach, Send creates test invitations, labelled), bottom button renamed "Research & sources". Merge when [done] arrives and check by screenshot on ?id=2f7e4991. Outreach drafts for the top 3 of CREEM and Verda are pre-drafted (cached).
- Contract v9: `ProductInput.ownedDomains` (extra owned domains, e.g. a former brand's site), merged into the profile in src/main.ts.
- Contract version: v10 (Opportunity.bought: considered, optimal). All wired in src/main.ts.
- Last merge: main e1599cf (pushed): rank a465a9a (partner note treats page text as untrusted), UI 510ef48 (invitation cards), UI 4063c86 (simple page). Check passes (258 tests).
- Smoke test: passed at 096f6df.
- Not yet merged: nothing. Open blockers: none. In progress: nothing.
- QA: 9-step browser click-through of the simple page and the details on Carrd (1440x900) passed, no console errors or failed requests. Loading test sales took 102 s while four analyses ran: do not start an analysis during the demo. Screenshots: scratchpad/qa2/.
- Known leftovers, not being fixed: quo.com (a business-phone vendor's blog) is independent with a silver offer in the demo run; softwarefinder.com has no offer; propicked.com and prospeo.io are absent on the last 2 dates and keep their offers (the rule is 3). The heatmap's "top 15" is by appearances, the ranked table by score.
- Demo script: docs/demo-script.md.
- Dev server: `npx tsx src/main.ts` on port 3000; restart with `kill $(lsof -ti tcp:3000)` then start in background. Do not restart while an analysis runs.
- Managers still running (idle, for bug fixes): hub-sim-manager, hub-rank-manager, hub-creem-manager; wallinelias-manager on the remote machine. Stop the hub ones with team.mjs stop --all when the human says the demo is over.
- Keenable monitors on the human's account: mon_8515b08b1684446483798486, mon_1f33b9534cf84063b5eb00ea (human told; delete after the demo if wanted).
- Notes: headless agents cannot run `npx tsx`; leader runs real scripts on request. UI checks: `chromium --headless=new --screenshot`. A push can be refused by a worker's file reservation: message the manager, do not bypass.
