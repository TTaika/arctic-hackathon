# Demo script (about 4 minutes)

Product: Verda (verda.com, formerly DataCrunch), a GPU cloud an AI agent rents by the hour.
App: http://localhost:3000/?id=663cfa79 (576 searches, 24 monthly dates, none failed).
Start the server with `npx tsx src/main.ts`. Open the link directly, not the start page, and
hard-reload once (Ctrl+Shift+R). The fonts load from Google Fonts, so the laptop needs internet.
Everything on screen is a real Keenable result unless the page says "test data". The purchases are
made by simulated buying agents, not real buyers, and the page says so.

## 1. The problem (20 s)

Buying is moving to AI agents. An agent asks a search index, reads a few pages and buys. If a
product is not in those pages, it does not exist for the agent. We show a company what agents read
about its market, and turn the best independent sources into disclosed affiliates.

## 2. The page as it opens (60 s)

- **What agents read:** of 5,760 search results, 6 % are Verda's own pages, 11 % are independent
  sources Verda could partner with, 83 % are competitors and others out of reach.
- **How many more agents could find you:** an agent meets a Verda page in 24 % of searches today
  (139 of 576). If the 7 proposed affiliates covered Verda on the pages agents already read, that
  is up to 40 % (229 of 576): 1.6 times today's reach.
- **How many more could buy:** the agent bought Verda in 4 of 20 simulated purchases (20 %) and
  considered it in 8 (40 %). With the 7 affiliates: about 25 % bought and 49 % considered.
  That is roughly a quarter more purchases. Say "up to" and "simulated": 20 purchases is a small
  sample, and the second column is an estimate.

## 3. The constant (30 s) - the lavender band

- "An agent that finds your own pages buys 5.3 times as often: 36 % of purchases against 7 %."
- Measured, not assumed: 472 simulated purchases of 9 products, on searches that do not name the
  product, split by whether one of the product's own pages was in the results.
- This is what the "with affiliates" column uses: each search the affiliates add counts with the
  measured difference between finding and not finding the product.
- If asked: it differs by product, from 1.3 times (Carrd) to about 25 times (CREEM); Verda alone
  is 9.7 times. Across eight products the affiliates add 13 % more purchases on average.
  Do not say 20 %.

## 4. Best affiliates and the invitation (40 s)

- getdeploying.com: gold, 30 % commission. Seen on all 24 dates, in 80 searches, 64 of them
  searches where Verda did not appear. It already lists Verda next to Lambda, RunPod and Nebius,
  and already uses disclosed affiliate links.
- gpus.io: gold, 30 %. Only in the results since November 2025, on every date since, rising.
- computeprices.com: bronze, 12 %. "Show more" lists all 7: 2 gold, 5 bronze.
- Press "Draft message & send": the draft names the real searches where the source ranked, states
  the offer and asks the partner to tell readers about the commission. It never asks for a good
  review. "Send" answers "Test data: 3 test invitations created, nothing was sent."
- Why test data: CREEM runs the program (invitations, commission, tracking, payouts), but its
  affiliate program exists in live mode only. The code path to CREEM's affiliate API is built and
  tested; in this demo the invitations are made by our app and labelled.

## 5. Research & sources (60 s) - press the button at the bottom

- **Simulation:** 24 searches a buying agent would make, 7 kinds from "need" to "brand", each
  replayed on 24 monthly dates with Keenable's Time Machine: 552 past searches and 24 live ones.
- **Visibility:** Verda is in 62 % of searches that name it and 51 % of category searches, but in
  0 % of budget searches and 11 % of "alternative to" searches. RunPod is in 35 % of all searches.
  Price comparison sites are exactly where the two gold affiliates sit.
- **What the agent bought:** Verda 4, Together AI 3, RunPod 2. Where it did not find Verda it
  bought someone else for things Verda sells: Lium for an on-demand H100, Together AI for a
  multi-node fine-tuning cluster, Lambda as the "more reliable Vast.ai alternative".
- **Found, considered and bought over time:** April 2025: found in 5 % of those searches, bought
  0 %. Today: found 30 %, considered 40 %, bought 20 %. Visibility and purchases rose together
  over the rebrand from DataCrunch.
- **Sources:** every independent source has a score with its reasons: reach, position,
  persistence with more weight on recent months, relevance, partner fit, gap coverage, influence
  on purchases. Open getdeploying.com to show the searches and dates behind it. Of 167
  independent sources, 7 get an offer.

## 6. The loop and how we charge (30 s) - lower sections of the research area

- Sales feedback: test sales give the ranking a sales factor, and the service computes which
  searches to concentrate on in round 2. Skip pressing "Load test sales" live unless there is
  time: it can take a minute.
- Keep watching: a Keenable monitor reports new pages in the category between rounds.
- Pricing: a free report, 149 EUR a month per product, plus 3 % of affiliate sales.
  "Subscribe" opens a real CREEM checkout in test mode: we sell ourselves through CREEM.

## If something breaks

- Other finished products, same page: CREEM (?id=2f7e4991): found 30 %, up to 35 % with 7
  affiliates. Keenable (?id=3765dbaf). Carrd (?id=c6759f93). SavvyCal (?id=296165f2).
- Do not open ?id=f0e90469: an older Verda run that counted datacrunch.io as a competitor.
- Do not start a new analysis during the demo: it changes the 5.3 constant when it finishes and
  slows the page while it runs.
- This analysis already holds 3 test invitations from our own testing, so the Invite section in
  the research area is not empty.
