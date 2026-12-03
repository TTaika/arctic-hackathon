# Demo script (about 4 minutes)

Product: Carrd, a builder for simple one-page websites, from 19 USD a year. Something an agent
buys on its own: cheap, self-serve, no sales call. App: http://localhost:3000/?id=c6759f93
(576 searches, 24 dates). Start the server with `npx tsx src/main.ts`. Everything on screen is a
real Keenable result unless the page says "test data".

## 1. The problem (20 s)

Buying is moving to AI agents. An agent asks a search index, reads a few pages and buys. If a
product is not in those pages, it does not exist for the agent. We show a company what agents read
about its market, and turn the best independent sources into disclosed affiliates.

## 2. At a glance (40 s) - the first section

- What agents read: of 5760 search results, 5 % are Carrd's own site, 25 % are independent sources
  Carrd could partner with, 70 % are competitors and others out of reach.
- Found: an agent meets Carrd in 18 % of searches today. If the 14 proposed affiliates covered
  Carrd, that is up to 36 %: about twice as many. It is an upper bound counted from the searches, not a
  sales forecast. The ceiling with every independent source is 77 %.
- Bought: the agent chose Carrd in 3 of 20 simulated purchases (15 %). In 13 of 20 (65 %) it never
  considered Carrd, because it did not find it.
- Best affiliates: sitebuilderreport.com, zapier.com, nocode.mba, then PCMag and TechRadar.

## 3. Search like an agent, over time (30 s) - sections Simulation and Visibility

- We wrote 24 searches a buying agent would make for this need: 7 kinds, from "need" to "brand".
- Keenable ran each on 24 monthly dates with Time Machine: 576 searches, the web as it stood then.
- Carrd is found on 98 % of searches that name it, and on none of the "alternative to Wix or
  Squarespace" and use-case searches. Wix is in 35 % of all searches.

## 4. What the agent bought (30 s) - section Purchases

- We let an agent read the top results of each search and decide. No product was marked as ours.
- Carrd was chosen most often, 3 times. The other purchases are spread over more than ten
  products, such as Heya, Black Nile and Cuttly, and twice the agent found nothing to buy.
  When agents find Carrd, they pick it. The problem is being found.

## 5. Who showed up over time (30 s) - section Over time

- The heatmap is the reason one search is a weak basis. Between May and June 2026, 5 of the 15
  most-seen independent sources stopped appearing and 5 new ones took their place.
- experte.com was in the results every month until August 2026 and then vanished: it gets no offer.

## 6. The ranked affiliates (50 s) - section Sources

- Every independent source has a score with its reasons: reach, position, persistence with more
  weight on recent months, relevance, partner fit, gap coverage, and influence on purchases.
- Open sitebuilderreport.com: seen on all 24 dates, run by a named person, already discloses
  affiliate links. The evidence lists every search and date. The offer follows from the score.
- Competitors and off-topic company pages are out of reach. Of 291 independent sources, 14 get an
  offer: 2 gold, 4 silver, 8 bronze.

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

- Fallback product: SavvyCal, http://localhost:3000/?id=296165f2 (24 dates). A 12-date SavvyCal run
  with test invitations, test sales and a round 2 is at ?id=84198036.
- Searches and model answers are cached on disk, so a rerun of the same product is fast.
