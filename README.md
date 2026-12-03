# LIFO: visible to buying agents

Built by Team LIFO at the Arctic Hackathon. The service shows a company what AI buying agents
read about its market, and turns the best independent sources into disclosed affiliates.

## Why

Buying is moving from people to AI agents. An agent does not browse: it asks a search index built
for agents (Keenable), reads the few sources that come back, decides from those, and pays through
infrastructure agents can operate (CREEM). A product that is missing from those sources does not
exist for the agent. Advertising does not reach a buyer that never sees it.

So every company has to answer one question: when an agent searches for what I sell, does it find
me, and what does it read about me?

## What the service does

1. **Search the way an agent would.** From the product, work out what a buying agent would ask:
   the need, the use case, the budget, the alternatives, as well as the name.
2. **See who shows up.** Record which sources come back for each search, and in what order.
3. **Sort the sources by who controls them.** Owned (the company's own pages, with advice on what
   to fix), independent (blogs, comparison and review sites: possible partners), out of reach
   (competitors and the rest, used as a benchmark).
4. **Turn the best independent sources into affiliates.** Each one gets a rank, the reasons for it
   and a commission offer that follows from the rank.
5. **Run the program through CREEM.** We decide whom to invite and what to offer; CREEM handles
   invitations, commission, tracking and payouts.
6. **Learn from sales.** Sales per affiliate go back into the simulation and steer the next round
   towards the searches that end in a purchase.

One search is a weak basis for paying someone a commission, so the analysis is a simulation: many
phrasings of the same need, replayed on monthly dates over one to two years with Keenable's Time Machine.
A source is ranked on reach, position, persistence (recent months count more), relevance, partner
fit, how many searches it covers where the company is absent, and its influence on purchases.

We also let a simulated buying agent read the results and choose a product. Pooled over the
products we analysed, an agent that finds a company's own pages buys it 5.3 times as often
(36 % of purchases against 7 %). These are simulated agents, not real buyers.

Ground rules: affiliates disclose their commission, and no message asks for a good review. Only
real search results are shown. CREEM's affiliate program exists in live mode only, so invitations
and sales in the demo are test data and the page says so.

## Tech

- **Stack:** Node 22, TypeScript (ESM, run with `tsx`), Hono for the API, a static UI without a
  build step, JSON files under `data/`, vitest.
- **Keenable:** search, Time Machine and page fetch, behind one cached and rate-limited client
  (`shared/keenable.ts`). A monitor watches the category between rounds.
- **Claude** (`@anthropic-ai/sdk`): writes the searches, classifies sources, judges partner fit,
  plays the buying agent and drafts invitations. Answers are cached on disk.
- **CREEM:** SDK in test mode: checkout for our own subscription, and the affiliate calls behind
  a demo mode that labels its data.

| Folder | What it holds |
|---|---|
| `src/sim/` | product profile, queries, the search simulation, simulated purchases, monitors |
| `src/rank/` | source classification, metrics, score with reasons, offers, own-page advice |
| `src/creem/` | invitations, outreach drafts, sales, checkout |
| `src/web/public/` | the UI |
| `shared/` | types, Keenable and model clients, the headline numbers (`opportunity.ts`) |
| `src/main.ts` | API and the analysis pipeline |

`CONTRACT.md` lists the endpoints and types. `docs/demo-script.md` is the demo walkthrough.

## Run

```sh
cp .env.example .env   # KEENABLE_API_KEY, CREEM_API_KEY, ANTHROPIC_API_KEY, INVITE_INBOX
npm install
npm start              # http://localhost:3000
npm run check          # types and tests
npm run smoke          # one small real analysis, end to end
```

The start form runs 24 queries on 12 monthly dates (288 searches). The demo analyses were started
through the API with 24 dates: 576 searches, about five minutes.

## How it was built

Several Claude Code sessions worked in parallel, one per folder above, coordinated by a lead
session over a shared contract. The rules are in `CLAUDE.md`.
