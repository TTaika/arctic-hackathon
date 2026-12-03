// Hand-built simulated purchases (contract v4) for the Plausible fixture, for tests only.
// Every cited URL is a real hit of that query on the fixture's latest date, except one
// "www." variant that checks the domainOf fallback.
import type { AgentDecision, Simulation } from '../../shared/types.ts';

const AS_OF = '2026-12-01';

function decision(
  queryId: string,
  chosen: { product: string; domain: string | null; customer: boolean } | null,
  considered: string[],
  cited: string[],
): AgentDecision {
  return {
    queryId,
    asOf: AS_OF,
    readUrls: cited,
    considered,
    chosenProduct: chosen?.product ?? null,
    chosenDomain: chosen?.domain ?? null,
    customerConsidered: considered.some((c) => c.toLowerCase().startsWith('plausible')),
    customerChosen: chosen?.customer ?? false,
    citations: cited.map((url) => ({ url, domain: new URL(url).hostname.replace(/^www\./, ''), why: 'Compared the options.' })),
    reasoning: 'Picked the tool the pages recommended for this need.',
  };
}

const PLAUSIBLE = { product: 'Plausible Analytics', domain: 'plausible.io', customer: true };
const FATHOM = { product: 'Fathom Analytics', domain: 'usefathom.com', customer: false };

/**
 * Seven decisions, six on queries that do not name Plausible (q08 does).
 * Open decisions: Plausible considered 4 times, chosen twice; Fathom chosen twice; PostHog once; one undecided.
 * citedIn: escapeanalytics.com 2, analyticsvs.com 2 (one on q08), github.com/seuros 1 (cited twice in one decision).
 */
export function plausibleDecisions(): AgentDecision[] {
  return [
    decision('q06', PLAUSIBLE, ['Plausible', 'PostHog', 'Fathom'], [
      'https://escapeanalytics.com/the-5-best-privacy-first-analytics-platforms',
      'https://analyticsvs.com/learn/best-privacy-first-analytics-tools',
      'https://plausible.io/privacy-friendly-web-analytics',
    ]),
    decision('q12', { product: 'PostHog', domain: 'posthog.com', customer: false }, ['Plausible', 'PostHog', 'Matomo'], [
      'https://dev.to/alanwest/migrating-from-google-analytics-to-privacy-first-alternatives-in-2026-1m5b',
      'https://nesmachny.com/post/gdpr-compliant-google-analytics-alternatives-europe',
      'https://posthog.com/blog/ga4-alternatives',
    ]),
    decision('q13', FATHOM, ['Plausible', 'Fathom', 'Beampipe'], [
      'https://escapeanalytics.com/the-5-best-privacy-first-analytics-platforms',
      'https://www.foresite.dev/blog/privacy-friendly-google-analytics-alternatives',
    ]),
    decision('q11', { ...FATHOM, product: 'fathom  analytics' }, ['Matomo', 'Fathom'], [
      'https://hotjar.com/blog/google-analytics-alternatives',
      'https://bootstrap.build/articles/google-analytics-alternatives',
    ]),
    decision('q05', { ...PLAUSIBLE, product: 'plausible analytics ' }, ['Plausible', 'Kaunta'], [
      'https://github.com/seuros/kaunta',
      'https://github.com/seuros/kaunta#readme',
      'https://github.com/plausible/analytics',
    ]),
    decision('q08', PLAUSIBLE, ['Plausible', 'Fathom'], [
      'https://analyticsvs.com/compare/plausible-vs-fathom',
      'https://humblytics.com/blog/plausible-vs-fathom',
    ]),
    decision('q03', null, [], []),
  ];
}

/** The simulation with the hand-built decisions attached. */
export function withDecisions(sim: Simulation, decisions: AgentDecision[] = plausibleDecisions()): Simulation {
  return { ...sim, decisions };
}
