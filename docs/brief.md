You are helping our team, LIFO, design and build a product at a hackathon. We have three hours to build a working demo. This brief gives you the context: the problem, the idea, how the parts fit together and which part matters most. It contains no technical specifications on purpose. Choose the implementation yourself, and ask us when a product decision is unclear.

## The world we are building for

Buying is moving from people to AI agents. Soon an agent will do most of what a buyer does today: understand a need, research the options, compare them and pay.

An agent does not browse like a person. It asks a search index built for agents, such as Keenable, reads the few sources that come back and decides from those what to buy. It then pays through commerce infrastructure that agents can operate, such as CREEM.

This changes marketing. A product that is missing from the sources an agent reads does not exist for that agent. Advertising and brand design do not reach a buyer that never sees them. Every company will have to answer one question: when an agent searches for what I sell, does it find me, and what does it read about me?

## The product

We are building a service that makes a company's product or service visible to buying agents and keeps it visible. The company that wants the visibility is our customer. The service works as a loop.

1. **Search the way an agent would.** Take the customer's product and work out what a buying agent would ask when it needs something like it. Cover the need behind the product as well as its name: the use case, the budget, the alternatives a buyer would weigh. Run these searches on Keenable.
2. **See who shows up.** For each search, record which sources come back and in what order. Together they are the agent's picture of the market, and they decide what gets bought.
3. **Sort the sources by who controls them.**
   - **Owned sources** are ones the customer can change directly: its website, documentation, pricing page and profiles. For these, the service gives advice on what to fix.
   - **Independent sources** are blogs, news sites, review and comparison sites, newsletters and individual writers. The customer cannot edit them, but could partner with them.
   - **Out-of-reach sources** are competitors' own pages and anything else that could never be a partner. They are useful as a benchmark.
4. **Turn the best independent sources into affiliates.** A source that agents already rely on for these searches is the best marketer the customer could have. The service proposes these sources as affiliates: they cover the customer's product and earn a commission on the sales they bring.
5. **Run the affiliate program through CREEM.** CREEM already has an affiliate program: invitations, a commission rate that can differ per affiliate, tracking of each affiliate's clicks, sales and earnings, and payouts. Our service decides whom to invite and what to offer each one, sends the invitations, and leaves the management of the relationship to CREEM.
6. **Learn from sales.** CREEM shows which affiliates bring sales. That result goes back to the search simulation as direction: which searches, topics and kinds of source to concentrate on next. Over time the service shifts from "who appears in searches" to "who appears in the searches that end in a purchase".

## The part that matters most: finding and ranking affiliates

Our main interest is how the service finds potential affiliates and how it ranks them. Put most of your effort and care here. Everything around it can stay simple.

One search is a weak basis for a decision. Results change with the wording of the query and with time, and a source that ranks first today may be gone next month. So the analysis has to be a simulation that covers many searches and a long stretch of time.

- **Many queries.** Simulate the range of ways different buying agents would phrase the same need: different intents, buyer types, budgets and levels of detail.
- **A long period.** Keenable's Time Machine searches the web as it stood on an earlier date. Use it to replay the same searches at many points in the past, so that we see which sources appear month after month and which appeared once.
- **Parallel runs, if useful.** The simulations can run independently and side by side, for example each in its own Boat virtual machine, or with any other approach you prefer. Do this only where it helps.

The simulation should give every independent source a rank that a marketer can understand and trust. We expect these things to count:

- **Reach:** how many of the simulated searches the source appears in.
- **Position:** how high it ranks when it appears.
- **Persistence:** how steadily it has appeared over time, and whether it is rising or fading.
- **Relevance:** whether it writes about the customer's category, and whether it already mentions the customer or its competitors.
- **Partner fit:** whether it could realistically become an affiliate. It has an identifiable owner, it recommends products, and it may already use affiliate links.
- **Sales evidence:** once the program runs, what CREEM reports about the sales it brings.

Treat this list as a starting point and propose something better if you see it. Give the reasons for every rank in plain language, with the searches and dates behind it. A marketer who is about to pay someone a commission needs to see why.

The proposed compensation should follow from the rank. A source that appears often, high and steadily is worth more than one that appeared once. Explain the reasoning behind each offer.

## What a good result looks like

Someone gives the service a product. A little later they have:

- a picture of how visible the product is to buying agents today;
- the pages of their own that they should improve, and how;
- a ranked list of independent sources worth partnering with, with the evidence and a suggested offer for each;
- affiliate invitations ready to go out through CREEM.

After the program has run for a while, they also see which affiliates brought sales and how the service changed its focus because of that.

## The hackathon

- We have three hours to build the demo. Build the affiliate finding and ranking first, then the CREEM invitations, and leave out anything the demo does not show.
- The judges score technical execution, how well the product uses CREEM and Keenable, whether the business makes sense, creativity, and whether the demo runs.
- Both Keenable and CREEM have to do real work. Keenable is the engine of the analysis. CREEM runs the affiliate program and supplies the sales signal. Neither may be decoration.
- Several judges work at CREEM and know its affiliate features well. Use those features the way they are meant to be used.
- The demo should walk through the whole loop for one real product: the searches, who showed up over time, the ranked affiliates with reasons, the offers, the CREEM invitations, and sales feeding back into the simulation.
- How we charge our own customers is still open. Propose a pricing model that fits the product.

## Ground rules

- Affiliate relationships must be open. Partners disclose that they earn a commission, and the service never suggests disguising paid coverage as independent opinion. Agents and the people behind them rely on these sources because they trust them.
- Show only real results. If a search returns little, say so. Where the demo needs sales that have not happened, use CREEM's test mode and label them as test data.
- Keep everything outside the affiliate finding and ranking as simple as it can be.
