// The contract. CONTRACT.md describes it; this file is the source of truth for shapes.
// Only the leader edits this file.

// ---------- product ----------

export interface ProductInput {
  name: string;
  /** Homepage URL of the product. */
  url: string;
  /** Optional one-line hint from the customer. */
  description?: string;
  /** Optional known competitor names or domains. */
  competitors?: string[];
  /**
   * v9. Optional further domains the customer controls, e.g. a former brand's site after a rename.
   * The app adds them to `profile.ownedDomains`, so their pages count as owned.
   */
  ownedDomains?: string[];
}

export interface ProductProfile {
  name: string;
  /** Normalized with domainOf() from shared/domains.ts. */
  domain: string;
  oneLiner: string;
  /** Plain category name, e.g. "privacy-friendly web analytics". */
  category: string;
  audience: string;
  priceHint?: string;
  useCases: string[];
  competitors: { name: string; domain: string }[];
  /** The customer's own domains: site, docs, status page, profiles it controls. */
  ownedDomains: string[];
}

// ---------- simulation (src/sim) ----------

export type QueryIntent = 'need' | 'use-case' | 'category' | 'comparison' | 'alternative' | 'budget' | 'brand';

export interface SimQuery {
  /** 'q01', 'q02', ... stable inside one simulation. */
  id: string;
  text: string;
  intent: QueryIntent;
  /** Short label shared by related queries, e.g. "GDPR compliance". Used by the sales feedback. */
  topic: string;
  /** Which kind of buying agent or buyer asks this. */
  persona: string;
  budget?: string;
  detail: 'short' | 'detailed';
  /** True when the query text names the customer's product. */
  namesProduct: boolean;
}

/**
 * How a search was made.
 * - time-machine: Keenable Time Machine, the web as captured at `asOf`.
 * - published-before: normal search limited to pages published before `asOf`. A weaker
 *   stand-in used only when Time Machine is not enabled. Always say so in the UI.
 * - live: normal search, today's index.
 */
export type SearchMethod = 'time-machine' | 'published-before' | 'live';

export interface SearchHit {
  /** 1 = first result. */
  rank: number;
  url: string;
  /** domainOf(url). */
  domain: string;
  title: string;
  snippet: string;
  publishedAt?: string;
  acquiredAt?: string;
}

export interface SearchRun {
  queryId: string;
  /** The simulated date, 'YYYY-MM-DD'. */
  asOf: string;
  method: SearchMethod;
  hits: SearchHit[];
  /** Set when the search failed. `hits` is then empty. */
  error?: string;
}

/**
 * v4. One simulated purchase: a buying agent read the top results of one search and decided
 * what to buy. This is the step after search, and it shows which sources shape the choice.
 */
export interface AgentDecision {
  queryId: string;
  /** Date of the search whose results the agent read (the latest simulated date). */
  asOf: string;
  /** The result pages the agent read, in rank order. */
  readUrls: string[];
  /** Products the agent weighed, as it named them. */
  considered: string[];
  /** The product it would buy, or null when the pages gave it no basis to decide. */
  chosenProduct: string | null;
  /** Domain of the chosen product's vendor, when the agent could tell. */
  chosenDomain: string | null;
  customerConsidered: boolean;
  customerChosen: boolean;
  /** The pages that shaped the decision (a subset of readUrls) and what each contributed. */
  citations: { url: string; domain: string; why: string }[];
  /** One to three sentences in the agent's words. */
  reasoning: string;
}

export interface SimulationStats {
  planned: number;
  done: number;
  failed: number;
  /** Searches that worked but returned nothing. */
  empty: number;
  byMethod: Partial<Record<SearchMethod, number>>;
}

export interface Simulation {
  profile: ProductProfile;
  queries: SimQuery[];
  /** Simulated dates, ascending, 'YYYY-MM-DD'. The last one is today. */
  dates: string[];
  /** One per (query, date). */
  runs: SearchRun[];
  stats: SimulationStats;
  /** Honest remarks for the user, e.g. "Time Machine not enabled, used published-before". */
  notes: string[];
  /** The focus this simulation was steered by, if any. */
  focus?: Focus;
  /** v4. Simulated purchases on the latest date, one per query that had results. */
  decisions?: AgentDecision[];
}

export interface Progress {
  done: number;
  total: number;
  label: string;
}

export interface SimApi {
  buildProfile(input: ProductInput): Promise<ProductProfile>;
  generateQueries(profile: ProductProfile, opts: { count: number; focus?: Focus }): Promise<SimQuery[]>;
  runSimulation(
    profile: ProductProfile,
    queries: SimQuery[],
    opts: { dates: string[]; maxResults: number; focus?: Focus; onProgress?: (p: Progress) => void },
  ): Promise<Simulation>;
  /** v4. Lets a buying agent read the latest results of each query and decide what to buy. */
  simulateDecisions(sim: Simulation, opts?: { onProgress?: (p: Progress) => void }): Promise<AgentDecision[]>;
}

// ---------- watching (src/sim/monitors.ts, Keenable Monitors) ----------

/** A new page a Keenable monitor found for the product's category after the analysis. */
export interface WatchPage {
  url: string;
  domain: string;
  title: string;
  /** ISO time, or null when Keenable gave none. */
  foundAt: string | null;
  /** How the ranking classed this domain, or null when the simulation never saw it: a new source. */
  knownAs: SourceClass | null;
}

/** The standing Keenable monitor that keeps watching the category between simulation rounds. */
export interface Watch {
  monitorId: string;
  /** The plain-language topic the monitor watches. */
  topic: string;
  /** ISO time of the last read. */
  checkedAt: string;
  /** Newest first. Empty right after creation: a monitor only matches pages published later. */
  pages: WatchPage[];
}

// ---------- ranking (src/rank) ----------

/** owned: the customer can edit it. independent: could be a partner. out-of-reach: competitor or never a partner. */
export type SourceClass = 'owned' | 'independent' | 'out-of-reach';

export type SourceKind =
  | 'blog'
  | 'review-site'
  | 'comparison-site'
  | 'news'
  | 'newsletter'
  | 'forum'
  | 'directory'
  | 'video'
  | 'vendor'
  | 'docs'
  | 'other';

export type Trend = 'rising' | 'steady' | 'fading' | 'new' | 'one-off';

/** One appearance of a source in one simulated search. */
export interface SourceEvidence {
  queryId: string;
  queryText: string;
  asOf: string;
  rank: number;
  url: string;
  title: string;
}

export interface PartnerSignals {
  /** A named person or company runs it. */
  hasIdentifiableOwner: boolean;
  ownerName?: string;
  /** A real public contact address found on the site. Shown, never mailed in the demo. */
  contactEmail?: string;
  contactUrl?: string;
  recommendsProducts: boolean;
  usesAffiliateLinks: boolean;
  /** True when the site already discloses commissions. */
  disclosesAffiliation: boolean;
  /** What the page fetch found, in a sentence. */
  note: string;
}

export interface SalesEvidence {
  clicks: number;
  conversions: number;
  earningsCents: number;
  currency: string;
  /** Always true while CREEM runs in test mode. The UI must label it. */
  testData: boolean;
}

export interface SourceMetrics {
  /** Number of (query, date) searches it appeared in. */
  appearances: number;
  /** Share of distinct queries it appeared in at least once, 0..1. */
  reach: number;
  queriesHit: number;
  /** Mean rank when it appeared. */
  avgRank: number;
  bestRank: number;
  /** 0..1, higher = nearer the top. */
  position: number;
  /** Share of simulated dates on which it appeared at least once, 0..1. */
  persistence: number;
  trend: Trend;
  /** Appearances per date, same order as Simulation.dates. For sparklines and heatmaps. */
  timeline: number[];
  firstSeen: string;
  lastSeen: string;
  /** 0..1, does it write about the customer's category. */
  relevance: number;
  mentionsCustomer: boolean;
  mentionsCompetitors: string[];
  /** 0..1, could it realistically become an affiliate. */
  partnerFit: number;
  partnerSignals?: PartnerSignals;
  sales?: SalesEvidence;
  /** v4. Number of simulated purchases in which the agent cited this source. Absent without decisions. */
  citedIn?: number;
}

export interface ScoreFactor {
  factor: 'reach' | 'position' | 'persistence' | 'relevance' | 'partnerFit' | 'sales' | string;
  /** Weight, the weights of all factors sum to 1. */
  weight: number;
  /** Factor value 0..1. */
  value: number;
  /** weight * value * 100. */
  points: number;
  /** Plain-language sentence with the numbers behind it. */
  explanation: string;
}

export type OfferTier = 'gold' | 'silver' | 'bronze';

export interface Offer {
  tier: OfferTier;
  /** Suggested commission. CREEM sets the real rate on the program; this is advice to the marketer. */
  commissionPct: number;
  /** Why this tier, in plain language, following from the score factors. */
  reasoning: string;
}

export interface RankedSource {
  domain: string;
  class: SourceClass;
  classReason: string;
  kind: SourceKind;
  metrics: SourceMetrics;
  /** 0..100. Only meaningful for independent sources. */
  score: number;
  breakdown: ScoreFactor[];
  /** 2 to 4 plain-language sentences a marketer can read aloud. */
  reasons: string[];
  /** Every appearance, with the search and the date. */
  evidence: SourceEvidence[];
  topPages: { url: string; title: string; appearances: number }[];
  /** Present for independent sources worth inviting. */
  offer?: Offer;
}

export interface OwnedAdvice {
  /** The customer's page, or '' when the advice is about a missing page. */
  url: string;
  issue: string;
  advice: string;
  /** The searches that show the problem. */
  evidence: string[];
}

export interface Visibility {
  /** Share of searches in which any owned domain appeared, 0..1. */
  ownedShare: number;
  /** Mean rank of the best owned hit in the searches where one appeared, null if none. */
  avgOwnedRank: number | null;
  byDate: { asOf: string; ownedShare: number }[];
  byIntent: { intent: QueryIntent; ownedShare: number; searches: number }[];
  /** Share of searches by class, for the "who do agents read" picture. */
  byClass: Record<SourceClass, number>;
  topCompetitors: { domain: string; share: number }[];
  /** Two or three sentences. */
  summary: string;
  /** v4. What the simulated buying agents bought. Absent when the simulation has no decisions. */
  purchases?: {
    /** Decisions on queries that do not name the customer's product. */
    total: number;
    customerConsidered: number;
    customerChosen: number;
    /** Most chosen products, best first. */
    topChosen: { product: string; domain: string | null; count: number }[];
    /** One or two sentences. */
    summary: string;
  };
}

export interface RankingResult {
  visibility: Visibility;
  /** All sources, independent ones sorted by score descending first. */
  sources: RankedSource[];
  ownedAdvice: OwnedAdvice[];
  /** The factor weights used, sum to 1. */
  weights: Record<string, number>;
  notes: string[];
}

/** Direction for the next simulation, learned from CREEM sales. */
export interface Focus {
  round: number;
  /** Relative weights, 1 = neutral, above 1 = concentrate here. */
  topics: Record<string, number>;
  intents: Partial<Record<QueryIntent, number>>;
  sourceKinds: Partial<Record<SourceKind, number>>;
  /** Plain-language sentences: what changed and which sales caused it. */
  reasons: string[];
  basedOn: { domain: string; conversions: number; earningsCents: number }[];
  testData: boolean;
}

export interface RankApi {
  rankSources(
    sim: Simulation,
    opts?: { sales?: AffiliateSales[]; onProgress?: (p: Progress) => void },
  ): Promise<RankingResult>;
  /** Pure. Turns sales per source into direction for the next simulation. */
  computeFocus(sim: Simulation, ranking: RankingResult, sales: AffiliateSales[], round: number): Focus;
}

// ---------- CREEM (src/creem) ----------

/**
 * v7. Where a record comes from. 'creem': reported by the CREEM API. 'demo': made up by this app,
 * because CREEM's affiliate program exists in live mode only. Absent means 'creem'.
 */
export type DataSource = 'creem' | 'demo';

export interface InviteRequest {
  /** Source domain the invitation is for. */
  domain: string;
  /** Owner name if known, else the domain. */
  name: string;
  /** The source's real contact, for display only. */
  realContact?: string;
  /** The address CREEM mails. In the demo always an inbox of ours. */
  sendTo: string;
  offer: Offer;
}

export interface InviteResult {
  domain: string;
  sentTo: string;
  inviteId?: string;
  status: 'pending' | 'accepted' | 'canceled' | 'rejected' | 'duplicate' | 'failed';
  mode: 'test' | 'live';
  error?: string;
  createdAt?: string;
  /** v7. 'demo' = no invitation was sent; this record is test data made by the app. */
  source?: DataSource;
}

export interface Commission {
  id: string;
  amountCents: number;
  currency: string;
  status: 'pending' | 'approved' | 'paid' | string;
  /** CREEM transaction id of the sale. */
  sale: string | null;
  tier: number;
  createdAt: string;
}

export interface AffiliateSales {
  affiliateId: string;
  email: string;
  name: string;
  /** Source domain, mapped back from the invitation address. */
  domain?: string;
  status: string;
  referralCode: string;
  referralLink: string;
  clicks: number;
  conversions: number;
  earningsCents: number;
  currency: string;
  commissions: Commission[];
  testData: boolean;
  /** v7. 'demo' = no sale happened; clicks, conversions and earnings are test data made by the app. */
  source?: DataSource;
}

export interface CreemStatus {
  configured: boolean;
  mode: 'test' | 'live';
  /** The demo product sold through CREEM, if set up. */
  product?: { id: string; name: string; priceCents: number; currency: string };
  error?: string;
}

/** A ready-to-send, personal message that goes with a CREEM invitation. Written for a human to send. */
export interface Outreach {
  domain: string;
  subject: string;
  /** Plain text. Names the evidence, states the offer, and asks the partner to disclose the commission. */
  body: string;
}

export interface CreemApi {
  status(): Promise<CreemStatus>;
  sendInvites(reqs: InviteRequest[]): Promise<InviteResult[]>;
  /** Current state of all invitations in CREEM, mapped to source domains where possible. */
  listInvites(): Promise<InviteResult[]>;
  /** Affiliates with clicks, conversions, earnings and commissions. The sales signal. */
  getSales(): Promise<AffiliateSales[]>;
  /** A CREEM checkout for the demo product carrying the affiliate's code. Test mode only. */
  createTestCheckout(affiliateCode: string): Promise<{ checkoutUrl: string; mode: 'test' | 'live' }>;
  /** v3. Drafts the personal message for one source from its ranking evidence and offer. Uses the LLM. */
  draftOutreach(profile: ProductProfile, source: RankedSource): Promise<Outreach>;
  /** v3. A CREEM checkout for our own subscription (the pricing in PLAN.md), so we sell ourselves through CREEM. */
  createSubscriptionCheckout(): Promise<{ checkoutUrl: string; mode: 'test' | 'live' }>;
}

// ---------- analysis (src/main.ts, HTTP API) ----------

export type AnalysisStatus = 'queued' | 'profiling' | 'generating-queries' | 'searching' | 'ranking' | 'done' | 'error';

export interface AnalysisOptions {
  /** Number of queries, default 24. */
  queryCount?: number;
  /** Number of monthly snapshots back from today, default 12. */
  months?: number;
  /** Results per search, default 10. */
  maxResults?: number;
}

/**
 * v8. The headline numbers of an analysis: what agents read, and how many more searches and
 * purchases the proposed affiliates could put the product in front of. Counted from the stored
 * searches, decisions and ranking. The "with affiliates" numbers are upper bounds, not forecasts:
 * they assume every proposed affiliate covers the product on the pages agents already read.
 */
export interface Opportunity {
  /** Every result slot of every search, by who controls the page. The three shares sum to 1. */
  results: {
    total: number;
    owned: number;
    independent: number;
    outOfReach: number;
    ownedShare: number;
    independentShare: number;
    outOfReachShare: number;
  };
  /** Searches (query x date) in which the agent could meet the product. */
  found: {
    searches: number;
    /** Searches with one of the customer's own pages in the results. */
    now: number;
    nowShare: number;
    /** Sources with an offer. */
    affiliates: number;
    /** Searches with an own page or a page of a source with an offer. */
    withAffiliates: number;
    withAffiliatesShare: number;
    /** Searches with an own page or a page of any independent source: the ceiling. */
    withAllIndependent: number;
    withAllIndependentShare: number;
  };
  /** Simulated purchases on searches that do not name the product. Absent without decisions. */
  bought?: {
    total: number;
    /** Purchases in which the agent chose the customer's product. */
    now: number;
    nowShare: number;
    /** v10. Purchases in which the agent weighed the customer's product (chosen ones included). */
    considered: number;
    consideredShare: number;
    /**
     * v10. The best case: the agent finds the product in every purchase, and picks it as often as
     * it does today when it weighs it (`now / considered`). An estimate. Absent when `considered` is 0.
     */
    optimal?: { considered: number; consideredShare: number; bought: number; boughtShare: number };
    /**
     * v11. What the proposed affiliates could change, an estimate: the agent weighs the product in
     * as many more purchases as the affiliates add searches (`found.withAffiliatesShare - found.nowShare`,
     * capped at all purchases), and buys at today's rate when it weighs it. Counts are rounded.
     * Absent when `considered` is 0.
     */
    withAffiliates?: { considered: number; consideredShare: number; bought: number; boughtShare: number };
    /**
     * v12. Set when `withAffiliates` rests on rates measured over many simulated purchases (all
     * analysed products, all simulated dates) instead of this product's own few: how often the
     * agent bought or weighed a product when one of its own pages was in the results, and when not.
     */
    basis?: PurchaseRates;
    /** Purchases in which the agent never weighed the customer's product: it did not find it. */
    notConsidered: number;
    notConsideredShare: number;
    /** Purchases the customer lost in which the agent read a page of a source with an offer. */
    reachable: number;
    reachableShare: number;
  };
  /**
   * v12. One row per simulated date that has purchases: how visible the product was to the buying
   * agent and what it did. Present when purchases exist on two or more dates.
   */
  timeline?: { asOf: string; purchases: number; foundShare: number; consideredShare: number; boughtShare: number }[];
  /** Sources with an offer, best score first. */
  best: {
    domain: string;
    tier: OfferTier;
    commissionPct: number;
    score: number;
    /** Searches in which the source appeared. */
    searches: number;
    /** Of those, searches without any own page: the reach this source alone would add. */
    addedSearches: number;
    addedShare: number;
  }[];
}

/** v12. Measured over simulated purchases on searches that do not name the product. Shares 0..1. */
export interface PurchaseRates {
  purchases: number;
  products: number;
  boughtWhenFound: number;
  boughtWhenNotFound: number;
  consideredWhenFound: number;
  consideredWhenNotFound: number;
}

export interface Analysis {
  id: string;
  createdAt: string;
  input: ProductInput;
  options: Required<AnalysisOptions>;
  status: AnalysisStatus;
  progress: Progress;
  error?: string;
  /** Round 1 is the first run. A rerun steered by sales is round 2, and so on. */
  round: number;
  /** The analysis this one was rerun from. */
  parentId?: string;
  profile?: ProductProfile;
  simulation?: Simulation;
  ranking?: RankingResult;
  invites: InviteResult[];
  sales?: AffiliateSales[];
  /** Direction learned from sales, to steer the next round. */
  focus?: Focus;
  /** Set once the category is watched by a Keenable monitor. */
  watch?: Watch;
  /** v7. How this analysis got its invitations and sales. 'demo' = test data made by the app. */
  affiliateMode?: DataSource;
  /** v12. Simulated purchases on earlier dates, added by POST /api/analyses/:id/history. */
  history?: AgentDecision[];
  /** v8. Added by GET /api/analyses/:id once the ranking exists. Not stored. */
  opportunity?: Opportunity;
}

export interface AnalysisSummary {
  id: string;
  createdAt: string;
  name: string;
  status: AnalysisStatus;
  round: number;
  parentId?: string;
}
