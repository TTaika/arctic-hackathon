# Demo script (about 4 minutes)

Product: CREEM itself, the payments and merchant-of-record tool an AI agent needs to sell and get
paid. App: http://localhost:3000/?id=2f7e4991 (576 searches, 24 dates). Start the server with
`npx tsx src/main.ts`. Everything on screen is a real Keenable result unless the page says
"test data". The page opens on three things only; "Research & sources" opens the rest.

## 1. The problem (20 s)

Buying is moving to AI agents. An agent asks a search index, reads a few pages and buys. If a
product is not in those pages, it does not exist for the agent. We show a company what agents read
about its market, and turn the best independent sources into disclosed affiliates.

## 2. The three numbers (50 s) - the page as it opens

- What agents read: of 5,760 search results, 10 % are CREEM's own site, 13 % are independent
  sources CREEM could partner with, 77 % are competitors and others out of reach.
- Found: an agent meets CREEM in 30 % of searches today, and in up to 35 % if the 7 proposed
  affiliates covered it. That is an upper bound counted from the searches, not a sales forecast.
  The ceiling with every independent source is 59 %.
- Bought: the agent chose CREEM in 5 of 18 simulated purchases (28 %), more than any other product;
  Paddle came second with 4. In 9 of 18 it never considered CREEM, because it did not find it.
- Best affiliates: supastarter.dev and fintechspecs.com at silver, five more at bronze. No source
  earns gold: none is both steady over the two years and still there in recent months.

## 3. Research & sources: search like an agent, over time (30 s) - Simulation and Visibility

- We wrote 24 searches a buying agent would make for this need: 7 kinds, from "need" to "brand".
- Keenable ran each on 24 monthly dates with Time Machine: 576 searches, the web as it stood then.
- CREEM is found on 98 % of searches that name it, and on 5 % of searches that describe the need
  without a name. Paddle is in 49 % of all searches.

## 4. What the agent bought (30 s) - Purchases

- We let an agent read the top results of each search and decide. No product was marked as ours.
- Where it found CREEM it bought CREEM. Where it did not, it bought someone else for things CREEM
  does: Tanso for "billing backend an AI coding agent can operate via API", Rekomi for an affiliate
  program with automatic payouts, Pocketsflow for an MCP server that creates checkouts.

## 5. Who showed up over time (20 s) - Over time

- The heatmap is the reason one search is a weak basis. supastarter.dev was seen on 16 of 24
  dates and is fading; fintechspecs.com only exists in the results since June 2026.

## 6. The ranked affiliates (50 s) - Sources

- Every independent source has a score with its reasons: reach, position, persistence with more
  weight on recent months, relevance, partner fit, gap coverage, and influence on purchases.
- Open supastarter.dev: it already compares CREEM with Paddle, Lemon Squeezy and Polar. The
  evidence lists every search and date. The offer follows from the score.
- Competitors and off-topic company pages are out of reach. Of 196 independent sources, 7 get an
  offer: 2 silver, 5 bronze.

## 7. Invitations and sales (40 s) - sections Invite and Sales

- Select sources, draft the personal message: it names the real search where the source ranked,
  states the offer and requires the partner to disclose the commission. It never asks for a good review.
- CREEM runs the program: invitations, commission, tracking, payouts. CREEM's affiliate program
  exists in live mode only, so in this demo the invitations and sales are test data made by our
  app, and the page says so. The code path to CREEM's affiliate API is built and tested.
- Load test sales: the ranking gets a sales factor, and the service computes where to look next.
- Round 2 runs the simulation again, concentrated on the searches that led to sales.

## 8. Keep watching, and how we charge (20 s) - sections Watch and Pricing

- A Keenable monitor watches the category every day and reports new pages between rounds.
- Pricing: a free report, 149 EUR a month per product, plus 3 % of affiliate sales.
  The Subscribe button opens a real CREEM checkout in test mode: we sell ourselves through CREEM.

## If something breaks

- Other finished products, same page: Verda, GPU cloud (?id=663cfa79): found in 24 % of searches,
  up to 40 % with 7 affiliates, 2 at gold. Carrd (?id=c6759f93, has test invitations and sales
  stored). SavvyCal (?id=296165f2).
- Do not start a new analysis during the demo: runs share the Keenable and model limits, and
  loading test sales took over a minute while four were running.
- Searches and model answers are cached on disk, so a rerun of the same product is fast.
