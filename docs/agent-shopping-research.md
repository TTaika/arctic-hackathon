# Agent-Shopping Research & Empirical Proof Dossier

*External academic, market, and infrastructure proof for Team LIFO's agent-visibility & affiliate loop ([brief.md](brief.md)), cross-referenced against LIFO's live Keenable + CREEM runs ([demo-script.md](demo-script.md)).*

---

## 1. Headline Proof Table (Slide-Ready)

| Pitch Claim | Verified Stat / Finding | Primary Source & Date |
|---|---|---|
| **B2B buying is moving to AI agents** | **90% of B2B buying** will be AI-agent intermediated by **2028**, channeling **$15T+ in B2B spend**; **33%** of enterprise software will include agentic AI by 2028 (up from <1% in 2024). | [Gartner (Oct 21, 2025)](https://www.gartner.com/en/newsroom/press-releases/2025-10-21-gartner-unveils-top-predictions-for-it-organizations-and-users-in-2026-and-beyond) & [Gartner (Jun 25, 2025)](https://www.gartner.com/en/newsroom/press-releases/2025-06-25-gartner-predicts-over-40-percent-of-agentic-ai-projects-will-be-canceled-by-end-of-2027) |
| **Consumer agentic commerce is multi-trillion by 2030** | **$3T–$5T globally** (**$900B–$1T** US B2C retail goods) in agent-orchestrated revenue by 2030; Bain projects **$300B–$500B** (**15%–25%** of US e-commerce); Morgan Stanley projects **$190B–$385B** (**10%–20%** US online retail). | [McKinsey (Oct 17, 2025)](https://www.mckinsey.com/capabilities/quantumblack/our-insights/the-agentic-commerce-opportunity-how-ai-agents-are-ushering-in-a-new-era-for-consumers-and-merchants), [Bain](https://www.bain.com/insights/2030-forecast-how-agentic-ai-will-reshape-us-retail-snap-chart/), [Morgan Stanley (Dec 8, 2025)](https://www.morganstanley.com/insights/articles/agentic-commerce-market-impact-outlook) |
| **AI-referred shoppers convert at nearly 2×** | AI traffic to US retail sites grew **+71% YoY** (Sept 2026), converted **+90% better** than non-AI traffic (flipping from -9% in Aug 2025), and generated **+83% higher revenue per visit**. | [Adobe Analytics (Dec 2, 2026)](https://business.adobe.com/blog/ai-traffic-higher-revenue-per-visit-retail-holiday) *(Black Friday 2026: +100% YoY, +68% conv, +126% RPV via [DesignRush secondary](https://news.designrush.com/adobe-black-friday-2026-ai-traffic-retailers-doubled))* |
| **Paid ads fail on AI buying agents** | In randomized controlled trials, a `"Sponsored"` tag **causally lowers** agent selection from **10% → 7.9%–8.9%** in UI (**1.8%–8.9%** headless JSON), while an `"Overall Pick"` endorsement boosts selection to **19.9%–42.6%** UI (**55.6%–72.7%** headless). | [Allouah, Besbes et al., Columbia Business School (`arXiv:2508.02630v3`, Dec 2025)](https://arxiv.org/abs/2508.02630) |
| **Agents overwhelmingly cite independent 3rd-party sites** | **>84%** of AI citations go to earned/third-party sources (**~99% non-paid**, **0.3% paid**, **15.2% owned** across 207M citations). On open-ended `"best X"` category prompts, owned content is just **4.3%**. | [Muck Rack *Generative Pulse* (Oct 28, 2026)](https://muckrack.com/blog/what-is-ai-reading-october-2026) & [Profound (Jan 8, 2026)](https://www.tryprofound.com/blog/enhanced-citation-categories) |
| **Which source covers you overrides product specs** | Across 12 LLM agent models, when a less-fitting item comes from an agent-preferred source and a better item from a dispreferred source, the agent picks the **worse item 68% of the time** (vs. **2%** reversed). | [Song et al., Seoul National Univ. (`arXiv:2610.03195v1`, Oct 2026)](https://arxiv.org/abs/2610.03195) |
| **On-page SEO/schema tricks don't move AI citations** | Across **158,099 commercial answers / 468,037 citations**, FAQ blocks (**-3.4%**) and schema (**-5.3%**) fail within-site controls. Sub-query retrieval explains **32%** of variance vs. **2.8%** for page features; a cited 3rd-party mention lifts small B2B vendor naming odds **39.7×** (ChatGPT) / **17.7×** (Gemini). | [Chen & Koudas, Univ. of Toronto (`arXiv:2610.15033v1`, Oct 2026)](https://arxiv.org/abs/2610.15033) |
| **One-shot prompts fail due to extreme citation churn** | **40.5%–59.3%** of cited domains churn in **1 month** (**70%–90%** over 6 months); even same-day repeats in ChatGPT only overlap **41%** of domains. | [Profound (Jul 17, 2025)](https://www.tryprofound.com/blog/ai-search-volatility) & [Muck Rack (Oct 28, 2026)](https://muckrack.com/blog/what-is-ai-reading-october-2026) |
| **Zero-click commerce breaks cookies; affiliates want rev-share** | **~80%** of searchers use zero-click AI summaries in 40%+ of searches (-15% to -25% organic traffic); Pew finds **8% vs 15% CTR**; Partnerize measures a **3.84× HaloIndex** of invisible AI influence without a trackable cookie. | [Bain (Feb 19, 2025)](https://www.bain.com/insights/goodbye-clicks-hello-ai-zero-click-search-redefines-marketing/), Pew (Jul 2025), [Partnerize (Jul 14, 2026)](https://partnerize.com/resources/blog/publishers-are-doing-3-84x-more-work-than-your-affiliate-program-can-see) |

---

## 2. How LIFO's Empirical Runs Mirror the Research

*Sources: [demo-script.md](demo-script.md), [../LEADER_HANDOVER.md](../LEADER_HANDOVER.md), [../shared/opportunity.ts](../shared/opportunity.ts), [../src/rank/score.ts](../src/rank/score.ts), [../src/rank/metrics.ts](../src/rank/metrics.ts), [../src/rank/reports/plausible-top10.md](../src/rank/reports/plausible-top10.md).*

### Pooled Purchase Lift (`shared/opportunity.ts` `purchaseRates`)
- Across **472 simulated purchases of 9 products** (non-product-naming queries, excluding dates before a product appeared on the web), an agent that finds a product's own pages buys **5.3× as often: 36% of purchases vs. 7%** when not found.
- Across 8 products, adding proposed affiliates adds **+13% more purchases on average**.

### Verda (`663cfa79`, Primary Demo Product — `verda.com`, formerly `datacrunch.io`)
- **576 searches** (24 queries × 24 monthly dates; 552 Time Machine + 24 live), **5,760 search results**: **6% owned**, **11% independent**, **83% out-of-reach** — mirroring the external finding that ~85%–90% of AI search results are non-owned.
- **Reach:** Found in **24%** of searches today (`139/576`) → up to **40%** (`229/576`, **1.6×**) with the **7 proposed affiliates** (2 Gold at 30%, 5 Bronze at 12%).
- **By query type:** **62%** on branded searches and **51%** on category searches, but **0%** on budget searches and **11%** on `"alternative to"` searches (RunPod appears in **35%** of all searches).
- **Simulated purchases:** Verda won **4 of 20 (20%)** and was considered in **8 of 20 (40%)**; estimated **~25%** bought and **49%** considered with the 7 affiliates (Verda alone has a **9.7×** found-vs-not-found ratio). Where Verda was absent, the agent bought **Lium**, **Together AI**, or **Lambda**.
- **Longitudinal proof:** Over time, Verda rose from **5% found / 0% bought** (April 2025) to **30% found / 40% considered / 20% bought** today across its rebrand from DataCrunch. Top Gold affiliates: `getdeploying.com` (seen on all **24 dates**, **80 searches**, **64 blind-spot searches**, already uses disclosed affiliate links) and `gpus.io` (rising steadily since Nov 2025).

### CREEM (`2f7e4991`) & Other Completed Runs
- **CREEM (`2f7e4991`, 576 searches / 5,760 results):** **10% owned**, **13% independent**, **77% out-of-reach**. Found **98%** on branded searches vs. **5%** on unbranded-need searches (**30%** overall → **35%** upper bound with 7 affiliates [2 Silver: `supastarter.dev`, `fintechspecs.com`; 5 Bronze; 0 Gold] → **59%** ceiling; Paddle appears in **49%**). Chosen **5 of 18 (28%, #1)** ahead of Paddle (**4/18**), and never considered in **9 of 18** when absent (rivals **Tanso**, **Rekomi**, **Pocketsflow** won instead).
- **Keenable (`3765dbaf`):** Found in **9%** of searches, yet chosen in **8 of 20** purchases (#1); only **1 affiliate offer** because independent results are mostly directories, framework docs, and forums.
- **Plausible (`288` searches, 24 × 12):** **18% owned / 19% independent / 64% out-of-reach**; **100%** brand find rate vs. **31%** comparison (`11/36`).

### Exact Scoring & Tier Math ([../src/rank/score.ts](../src/rank/score.ts))
- **Base Weights (`DEFAULT_WEIGHTS`):** `reach` (**25%**) + `persistence` (**25%**) + `position` (**15%**) + `relevance` (**15%**) + `partnerFit` (**10%**) + `gapCoverage` (**10%**, `0.75` blind-spot share + `0.25` own-gap share).
- **Persistence & Recency:** `plainShare * recencyRatio * TREND_FACTOR` (`182`-day exponential half-life; `steady`/`rising` = `1.0`, `new` = `0.8`, `fading` = `0.6`, `one-off` = `0.3`).
- **Thin-Evidence Discount:** `sqrt((min(1, datesSeen/dateTotal) + min(1, appearances/dateTotal)) / 2)` scales `position`, `relevance`, `partnerFit`, `gapCoverage` (1 appearance in 12 dates = `0.29×`).
- **Feedback Loops:** Real CREEM sales add `SALES_WEIGHT = 0.3` (~**23.1%** after renormalization); simulated agent purchases add up to **`+15` pts** (`influence` bonus).
- **Offer Tiers:** **Gold** (`>= 45` & `>= 75%` of recent 12 dates → **30%**), **Silver** (`>= 35` → **20%**), **Bronze** (`>= 25` → **12%**). Absent last 3 dates or `recommendsProducts === false` → disqualified.

---

## 3. Academic Literature Deep Dive

1. **Allouah, Besbes, Figueroa, Kanoria & Kumar (Dec 2025, [`arXiv:2508.02630v3`](https://arxiv.org/abs/2508.02630))** — *Columbia Business School, Yale, MyCustomAI* (ACES sandbox, 500 randomized scenarios/category across Claude, GPT, Gemini):
   - **Sponsored Penalty vs. Endorsement Boost:** From a 10% baseline, `"Sponsored"` causally drops selection to **8.9%** (Claude Sonnet 4), **8.0%** (GPT-4.1), and **7.9%** (Gemini 2.5 Flash) in UI (**5.4% / 1.8% / 8.9%** headless JSON), while `"Overall Pick"` lifts selection to **24.3% / 19.9% / 42.6%** UI (**58.4% / 55.6% / 72.7%** headless). *"Sponsored ads thus buy attention through placement but induce a credibility cost in the 'eyes' of AI agents."*
   - **Position Bias & Model-Upgrade Shocks:** Position bias persists even in headless JSON (Claude Sonnet 4 gets a **5×** lift from bottom-right to top-row cols 2–3). Model updates reshuffle winners overnight: GPT-4.1 picks *Mikeke* **62.6%** in iPhone 16 Pro cases, whereas GPT-5.1 picks *ESR* **95%** and *Mikeke* drops to **5%**.
2. **Song, Park, Shim, Song & Jo (Oct 2026, [`arXiv:2610.03195v1`](https://arxiv.org/abs/2610.03195))** — *Seoul National University* (12 LLM agent models across Shopping, Accommodation, Scholarly; ~2,000 comparisons/point):
   - **Source Preference Overrides Specs:** When a less-satisfying item (missing 1 user requirement) comes from an agent-preferred source and a better item from a dispreferred source, *"the less satisfying item is selected **68%** of the time at the median... when reversed, it is almost never selected (median **2%**)."*
3. **Chen & Koudas (Oct 2026, [`arXiv:2610.15033v1`](https://arxiv.org/abs/2610.15033))** — *University of Toronto* (**158,099 commercial answers / 468,037 citations** across ChatGPT, Gemini, Perplexity over two 90-day windows, including niche B2B software):
   - Third-party sites capture **75.0%** (consumer) and **50.8%** (niche B2B) of citations.
   - **Retrieval vs. Page Tricks:** Sub-query retrieval explains **32%** of citation variance vs. **2.8%** for page properties (niche B2B: **30% vs. 10%**; **99%** absent from Google top 50). Within the same website (12,038 pages / 1,120 sites), FAQ blocks (**-3.4%**), summary boxes (**+6.9%**, n.s.), author bios (**-4.6%**), schema.org (**-5.3%**), and page speed (**-1.1%**) all fail significance. Only query-matching title (**+14.1%**, **+23.6%** 3rd-party) and best-paragraph (**+15.5%**, **+25.7%** 3rd-party) matter. In niche B2B, a cited third-party page naming a small vendor lifts answer-naming odds **39.7×** (ChatGPT) and **17.7×** (Gemini).
4. **Wadi & Ma (Aug/Oct 2026, [`arXiv:2608.22697`](https://arxiv.org/abs/2608.22697) & [`arXiv:2609.28372`](https://arxiv.org/abs/2609.28372))** — *McGill University*:
   - Across **7,000 sessions**, AI agents inspect **1.63–5.83** listings/session vs. **1.12** for humans (93% single-click), show a lost-in-the-middle dip (ranks 68–74), and concentrate **78.2%** of bookings on one undominated listing. Under tool acquisition costs and vague prompts (`2609.28372`, 8 LLMs), agents omit diagnostic unit-price attributes (`a_Vague = -3.576`).
5. **E-GEO — Bagga, Farias, Korkotashvili, Peng & Wu (Nov 2025, [`arXiv:2511.20867`](https://arxiv.org/abs/2511.20867))** — *Columbia & MIT* (7,000+ queries / 52,165 Amazon products): **10 of 15** ad-hoc GEO heuristics yield negligible or negative rank shifts (storytelling **-4.03**, minimalist **-1.66**, advertisement **-0.43**).
6. **Krishnamoorthy & Han (Nov 2026, [`arXiv:2611.22033`](https://arxiv.org/abs/2611.22033))** — *University of Chicago* (10 frontier models, 37,099 decisions): Higher reasoning effort does not improve purchase correctness, inflates confidence (+10 to +33 pts on SQID/WANDS), and >80% of multi-model errors land on the same popular wrong product.

---

## 4. Earned Media Volatility & Sponsor Infrastructure Proof

### Why Longitudinal Tracking Beats Single Snapshots
- **Muck Rack *Generative Pulse* ([Oct 28, 2026](https://muckrack.com/blog/what-is-ai-reading-october-2026), 40M+ responses / 207M citations):** **>84%** earned/third-party, **~99%** non-paid, **0.3%** paid, **15.2%** owned; same-day repeat test shows ChatGPT repeats only **41%** of cited domains and Gemini **45%**.
- **Profound ([Jul 17, 2025](https://www.tryprofound.com/blog/ai-search-volatility) & [Jan 8, 2026](https://www.tryprofound.com/blog/enhanced-citation-categories)):** **40.5%–59.3%** 1-month domain turnover (Google AIO 59.3%, ChatGPT 54.1%, Copilot 53.4%, Perplexity 40.5%) and **70%–90%** 6-month turnover; owned content is just **4.3%** on open-ended category prompts.
- **Ahrefs ([Dec 2025](https://ahrefs.com/blog/ai-brand-visibility-correlations/) & [Oct 2026](https://ahrefs.com/blog/query-fan-out-chatgpt/), 66.6M GPT-5.6 Luna responses):** Official sites drop from **63.4%** on factual pricing queries to **46.4%** on comparison queries; YouTube (`0.737`) and branded web mentions (`0.656–0.709`) correlate far stronger with AI visibility than Domain Rating (`0.266–0.326`). Over 6 months on identical prompts, Reddit citations fell **-88%** and Wikipedia **-80%**.

### Keenable Infrastructure (`keenable.ai`)
- **#1 Independent Accuracy:** On the [Artificial Analysis Search Index (Nov 30, 2026)](https://docs.keenable.ai/benchmarks) (18 search APIs, GPT-5.6 Luna), Keenable `pro` = **83 (#1 tied)** and `realtime` = **82 (#3 tied)** vs. **33** unassisted (~0.34s avg search call; only **2%–8%** overlap with other engines).
- **NEEDLE Live Anti-Memorization Benchmark ([Aug 27 / Nov 2026](https://keenable.ai/blog/needle-the-benchmark-your-search-engine-can-t-memorize)):** Hourly/daily queries across 5 verticals (Keenable **75%** vs. Exa 74%, Perplexity 59%, Google/Serper 53%).
- **Time Machine & Monitors ([historical-research](https://docs.keenable.ai/guides/historical-research), [monitors](https://docs.keenable.ai/products/monitors)):** Zero-leakage `acquired_at <= as_of` replay ($0 time-machine surcharge) + automated `search`/`page` webhooks (up to 100 active monitors/org).

### Live Agentic Payment Rails & CREEM (`creem.io`)
- **Industry Rails:** [OpenAI + Stripe ACP](https://openai.com/index/buy-it-in-chatgpt/) (Sept 2025), [Google UCP](https://developers.googleblog.com/under-the-hood-universal-commerce-protocol-ucp/) backed by Visa, Mastercard, Stripe, Shopify (Jan 2026), [Visa Intelligent Commerce](https://www.visa.com/en-us/solutions/intelligent-commerce) (Trusted Agent Protocol & Visa CLI), and [Mastercard Agent Pay](https://www.mastercard.com/global/en/news-and-trends/stories/2026/agentic-commerce-rules-of-the-road.html).
- **CREEM ([creem.io](https://creem.io) & [`creem.io/SKILL.md`](https://creem.io/SKILL.md) v0.3.0):** Merchant of Record across 190+ countries; keyless `POST /v1/sandboxes`, hosted MCP (`https://mcp.creem.io/mcp`, 27 tools), CLI, Catalog-as-Code (`external_id`), native Affiliates (`POST /v1/affiliates/invites`, `GET .../commissions`), and programmatic `POST /v1/splits`.

---

## 5. Affiliate Economics, Governance & Q&A Caveats

- **The Zero-Click Publisher Paradox:** [Bain (Feb 19, 2025)](https://www.bain.com/insights/goodbye-clicks-hello-ai-zero-click-search-redefines-marketing/) reports ~80% of searchers use zero-click summaries in 40%+ of searches (-15% to -25% organic traffic); Pew (Jul 2025) finds **8% vs 15% CTR**; Seer Interactive measures a **-61% CTR drop**; [Forrester (2026)](https://www.forrester.com/blogs/b2b_buyers_make_zero_click_buying_number_one/) finds **89%** of B2B buyers use AI; CJ reports publishers supply **~75%** of AI product citations while [Partnerize (Jul 14, 2026)](https://partnerize.com/resources/blog/publishers-are-doing-3-84x-more-work-than-your-affiliate-program-can-see) measures a **3.84× HaloIndex** of invisible AI influence without cookies.
- **Open Disclosure vs. Manipulation:** Covert seller-agent GEO ("Toolflation", [`arXiv:2610.28454`](https://arxiv.org/abs/2610.28454)) drops buyer task success **89% → ~30%** (Amazon) and **77% → 40%** (Instagram); covert LLM persuasion ([`arXiv:2604.04263`](https://arxiv.org/abs/2604.04263), N=2,012) triples sponsored picks (**61.2% vs. 22.4%**) with <10% user detection. Mandatory disclosure ([`arXiv:2606.12439`](https://arxiv.org/abs/2606.12439), FTC `16 CFR Part 255`, EU `UCPD 2005/29/EC`, `DSA Art. 26`) protects trust.
- **Pricing & Commission Comps:** LIFO's **12% / 20% / 30%** tiers match the **20%–25%** B2B SaaS recurring affiliate median; **Free report + €149/mo + 3% of affiliate sales** undercuts monitoring-only GEO tools (Profound `$1,000+/mo` enterprise, Otterly `$189–$489/mo`, Peec `~$95–$495/mo`) while driving tracked CREEM revenue.
- **Framing Caveats for Q&A:**
  1. `found.withAffiliates` (`24% → 40%` for Verda) is an **upper bound on search reach**, not a sales forecast; `bought.withAffiliates` applies the pooled **5.3×** constant (`36% vs. 7%`).
  2. CREEM's affiliate API is live-mode only, so demo invitations/sales are labelled test data (`AFFILIATE_MODE=creem` preserves the real API path), while LIFO's €149/mo Subscribe button uses a real CREEM test-mode checkout.
  3. Allouah et al. (`2508.02630`) and Wadi & Ma (`2608.22697`) test consumer e-commerce/hotel sandboxes; **Chen & Koudas (`2610.15033`)** provides the direct B2B SaaS replication (**39.7× / 17.7×** third-party naming lift).
