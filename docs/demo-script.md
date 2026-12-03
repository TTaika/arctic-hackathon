# Demo script (about 4 minutes)

Product: SavvyCal, a meeting scheduling tool. App: http://localhost:3000, open the SavvyCal analysis
with 576 searches (24 dates). Start the server with `npx tsx src/main.ts`. Everything on screen is a
real Keenable result unless the page says "test data".

## 1. The problem (20 s)

Buying is moving to AI agents. An agent asks a search index, reads a few pages and buys. If a
product is not in those pages, it does not exist for the agent. We show a company what agents read
about its market, and turn the best independent sources into disclosed affiliates.

## 2. Search like an agent, over time (40 s) - sections 1 to 3

- We wrote 24 searches a buying agent would make for this need: 7 kinds, from "need" to "brand".
- Keenable ran each on 24 monthly dates with Time Machine: 576 searches, the web as it stood then.
- Result: SavvyCal's own pages appear in 24 % of agent searches. On category searches: 1 %.
- "Who agents read": 79 % of results are competitors, 16 % independent sources, 5 % SavvyCal.

## 3. What the agent bought (30 s) - section 4

- We let an agent read the top results of each search and decide. No product was marked as ours.
- It chose Cal.com 5 times and SavvyCal 4 times out of 19, though SavvyCal is seen far less often.
  When agents find SavvyCal, they pick it. The problem is being found.

## 4. Who showed up over time (30 s) - section 5

- The heatmap is the reason one search is a weak basis. Between April and May 2026, 5 of the 15
  most-seen independent sources stopped appearing and 4 new ones took their place.
- A source that ranked first in March may be gone in June. So we rank on many searches and dates.

## 5. The ranked affiliates (60 s) - section 6

- Every independent source has a score with its reasons: reach, position, persistence with more
  weight on recent months, relevance, partner fit, gap coverage, and influence on purchases.
- Open smbguide.com: seen on every date, a named owner, already discloses affiliate links.
  The evidence lists every search and date. The offer follows from the score, with the reasoning.
- Competitors and off-topic company pages are out of reach. Sources agents stopped reading get no offer:
  open project-management.com, last seen in April 2026. Of 205 independent sources, 10 get an offer.

## 6. Invitations and sales (40 s) - sections 7 and 8

- Select sources, draft the personal message: it names the real search where the source ranked,
  states the offer and requires the partner to disclose the commission. It never asks for a good review.
- CREEM runs the program: invitations, commission, tracking, payouts. CREEM's affiliate program
  exists in live mode only, so in this demo the invitations and sales are test data made by our
  app, and the page says so. The code path to CREEM's affiliate API is built and tested.
- Load test sales: the ranking gets a sales factor, and the service computes where to look next.
- Round 2 runs the simulation again, concentrated on the searches that led to sales.

## 7. Keep watching, and how we charge (20 s) - sections 10 and 11

- A Keenable monitor watches the category every day and reports new pages between rounds.
- Pricing: a free report, 149 EUR a month per product, plus 3 % of affiliate sales.
  The Subscribe button opens a real CREEM checkout in test mode: we sell ourselves through CREEM.

## If something breaks

- A finished 12-date SavvyCal analysis and its round 2 are in the list as a fallback.
- Searches and model answers are cached on disk, so a rerun of the same product is fast.
