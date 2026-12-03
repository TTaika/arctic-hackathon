// Seams inside the ranking sector. Owned by hub-rank-manager; workers code against these.
// index.ts wires them: aggregate -> classify -> inspect partners -> score -> visibility.
import type {
  AffiliateSales,
  DataSource,
  Offer,
  PartnerSignals,
  ProductProfile,
  Progress,
  SalesEvidence,
  ScoreFactor,
  Simulation,
  SourceClass,
  SourceEvidence,
  SourceKind,
  SourceMetrics,
  OwnedAdvice,
  Visibility,
} from '../../shared/types.ts';

/** The parts of SourceMetrics that come from the search runs alone (metrics.ts). */
export type BaseMetrics = Omit<
  SourceMetrics,
  'relevance' | 'mentionsCustomer' | 'mentionsCompetitors' | 'partnerFit' | 'partnerSignals' | 'sales'
>;

/** Everything one domain did across the simulation. Built by metrics.ts `aggregate`. */
export interface Aggregate {
  domain: string;
  /** Every appearance, ordered by date then query id. */
  evidence: SourceEvidence[];
  /** Distinct URLs, most appearances first. */
  topPages: { url: string; title: string; appearances: number }[];
  /** Up to 6 distinct (title, snippet, url) samples for the classifier. */
  samples: { url: string; title: string; snippet: string }[];
  metrics: BaseMetrics;
  /** Gap coverage: share of this source's appearances in searches where no owned domain appeared, 0..1. */
  gapCoverage: number;
  /** Number of its appearances in such searches. */
  gapAppearances: number;
  /** v4. Texts of the queries whose simulated purchase cited it. Absent without decisions. */
  citedBy?: string[];
}

/** Totals the scoring sentences need ("14 of 24 queries"). */
export interface SimTotals {
  /** Searches that ran without error. */
  searches: number;
  queries: number;
  dates: number;
  /** The simulated dates, oldest first (timelines follow this order). Absent in older callers. */
  dateList?: string[];
  /** Searches in which no owned domain appeared. */
  gapSearches: number;
  /** v4. Number of simulated purchases. Absent without decisions. */
  decisions?: number;
}

/** classify.ts output per domain. */
export interface Classification {
  class: SourceClass;
  classReason: string;
  kind: SourceKind;
  /** 0..1 */
  relevance: number;
  mentionsCustomer: boolean;
  /** Competitor names it mentions. */
  mentionsCompetitors: string[];
  /** 'rule' when decided by owned/competitor rules, 'llm' otherwise, 'fallback' when the LLM failed. */
  decidedBy: 'rule' | 'llm' | 'fallback';
}

/** partner.ts output per domain. */
export interface PartnerResult {
  /** 0..1 */
  partnerFit: number;
  /** False when the source was not among the inspected candidates. */
  inspected: boolean;
  signals?: PartnerSignals;
  /**
   * True when the pages show the site sells its own product in the customer's category
   * (an unlisted competitor). index.ts then moves it to out-of-reach with `vendorReason`.
   */
  sellsCompetingProduct?: boolean;
  /** One sentence, e.g. "Swetrix sells its own privacy-first analytics service." */
  vendorReason?: string;
}

/** score.ts input for one independent source. */
export interface ScoreInput {
  domain: string;
  kind: SourceKind;
  metrics: SourceMetrics;
  gapCoverage: number;
  gapAppearances: number;
  totals: SimTotals;
  inspected: boolean;
}

export interface ScoreOutput {
  /** 0..100, rounded to an integer. */
  score: number;
  breakdown: ScoreFactor[];
  reasons: string[];
  offer?: Offer;
}

// ---------- function shapes (one module each) ----------

export type AggregateFn = (sim: Simulation) => { aggregates: Aggregate[]; totals: SimTotals };

export type ClassifyFn = (
  profile: ProductProfile,
  aggregates: Aggregate[],
  onProgress?: (p: Progress) => void,
) => Promise<Map<string, Classification>>;

export type InspectPartnersFn = (
  profile: ProductProfile,
  candidates: Aggregate[],
  onProgress?: (p: Progress) => void,
) => Promise<Map<string, PartnerResult>>;

/** SalesEvidence plus where it came from (v7). 'demo' when any of the domain's sales is demo data. */
export type RankSales = SalesEvidence & { source?: DataSource };

export type SalesByDomainFn = (sales: AffiliateSales[]) => Map<string, RankSales>;

export type VisibilityFn = (sim: Simulation, classOf: (domain: string) => SourceClass) => Visibility;

export type OwnedAdviceFn = (
  sim: Simulation,
  aggregates: Aggregate[],
  classOf: (domain: string) => SourceClass,
) => OwnedAdvice[];
