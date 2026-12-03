// Fixture for the mock API: a deterministic simulation for Plausible Analytics, shaped like shared/types.ts.
// Runs are generated from the source definitions below, then metrics, scores and evidence are DERIVED from
// those runs, so every number in the UI agrees with every other number.
// This is demo data. Notes on the analysis say so; it is never served by the real API.

export const TODAY = '2026-12-03';

export const PRODUCT = {
  name: 'Plausible Analytics',
  url: 'https://plausible.io',
  description: 'Simple, privacy-friendly web analytics',
  competitors: ['Google Analytics', 'Matomo', 'Fathom'],
};

export const PROFILE = {
  name: 'Plausible Analytics',
  domain: 'plausible.io',
  oneLiner: 'Lightweight, open source, cookie-free web analytics that needs no consent banner.',
  category: 'privacy-friendly web analytics',
  audience: 'Founders, marketers and developers who run small to mid-size websites in the EU and beyond',
  priceHint: 'From 9 EUR a month, 30 day free trial',
  useCases: ['GDPR-compliant site stats', 'replace Google Analytics', 'track campaigns without cookies', 'self-hosted analytics'],
  competitors: [
    { name: 'Google Analytics', domain: 'google.com' },
    { name: 'Matomo', domain: 'matomo.org' },
    { name: 'Fathom', domain: 'usefathom.com' },
    { name: 'Simple Analytics', domain: 'simpleanalytics.com' },
    { name: 'PostHog', domain: 'posthog.com' },
  ],
  ownedDomains: ['plausible.io', 'github.com/plausible', 'youtube.com/@plausibleanalytics'],
};

// ---------- queries ----------

const Q = (text, intent, topic, persona, extra = {}) => ({ text, intent, topic, persona, ...extra });
const QUERY_DEFS = [
  Q('how do I track website visitors without cookies', 'need', 'cookie-free tracking', 'founder'),
  Q('website analytics without a cookie consent banner', 'need', 'GDPR compliance', 'marketer'),
  Q('simple way to see where my traffic comes from', 'need', 'traffic sources', 'blogger', { detail: 'short' }),
  Q('I need to measure marketing campaigns but my EU customers hate tracking, what do I use', 'need', 'campaign tracking', 'marketer', { detail: 'detailed' }),
  Q('GDPR compliant analytics for a small SaaS landing page', 'use-case', 'GDPR compliance', 'founder'),
  Q('analytics for a static blog hosted on GitHub Pages', 'use-case', 'static sites', 'developer'),
  Q('track newsletter signups and goal conversions without Google', 'use-case', 'campaign tracking', 'marketer'),
  Q('self-hosted analytics for a homelab with docker', 'use-case', 'self-hosting', 'developer'),
  Q('best privacy-friendly web analytics tools', 'category', 'privacy analytics', 'marketer', { detail: 'short' }),
  Q('lightweight web analytics software', 'category', 'lightweight scripts', 'developer', { detail: 'short' }),
  Q('open source web analytics platforms compared', 'category', 'self-hosting', 'developer'),
  Q('cookieless analytics tools for agencies', 'category', 'cookie-free tracking', 'agency'),
  Q('plausible vs google analytics', 'comparison', 'replace Google Analytics', 'marketer', { namesProduct: true, detail: 'short' }),
  Q('plausible vs fathom vs simple analytics which one is better for a small blog', 'comparison', 'privacy analytics', 'blogger', { namesProduct: true }),
  Q('matomo vs plausible for GDPR compliance', 'comparison', 'GDPR compliance', 'founder', { namesProduct: true }),
  Q('google analytics alternative that respects privacy', 'alternative', 'replace Google Analytics', 'marketer'),
  Q('best alternatives to Google Analytics 4 for small business', 'alternative', 'replace Google Analytics', 'founder', { budget: 'under 50 EUR per month' }),
  Q('matomo alternative that is easier to set up', 'alternative', 'self-hosting', 'founder'),
  Q('cheap analytics tool under 10 euro a month', 'budget', 'pricing', 'blogger', { budget: 'under 10 EUR per month', detail: 'short' }),
  Q('free website analytics for a hobby project', 'budget', 'pricing', 'developer', { budget: 'free' }),
  Q('web analytics pricing comparison for a startup with 100k pageviews', 'budget', 'pricing', 'founder', { budget: 'under 30 EUR per month', detail: 'detailed' }),
  Q('plausible analytics pricing', 'brand', 'pricing', 'founder', { namesProduct: true, detail: 'short' }),
  Q('plausible analytics review', 'brand', 'reviews', 'marketer', { namesProduct: true, detail: 'short' }),
  Q('is plausible analytics worth it', 'brand', 'reviews', 'blogger', { namesProduct: true }),
].map((q, i) => ({
  id: `q${String(i + 1).padStart(2, '0')}`,
  detail: 'short',
  namesProduct: false,
  ...q,
}));
export const QUERIES = QUERY_DEFS;

const ALL_DATES = Array.from({ length: 12 }, (_, i) => {
  const m = 11 - i; // month index 0..11 of 2026, ascending
  const mm = String(12 - m).padStart(2, '0');
  return `2026-${mm}-03`;
});
export const DATES = ALL_DATES;

// ---------- sources ----------

const ALL = undefined;
// pos: how high it tends to rank (0..1). base: chance to be in a matching search. aff: intent affinity.
// trend: rising | steady | fading | new | oneoff
const S = (domain, cls, kind, o) => ({ domain, cls, kind, rel: 0.7, fit: 0.5, pos: 0.5, base: 0.2, aff: {}, trend: 'steady', pages: [], comps: [], mentions: false, ...o });

export const SOURCE_DEFS = [
  // owned
  S('plausible.io', 'owned', 'vendor', { rel: 1, pos: 0.7, base: 0.3, aff: { brand: 3, comparison: 1.4, alternative: 0.6, need: 0.4, 'use-case': 0.5, category: 0.4, budget: 0.7 }, mentions: true,
    pages: [['/', 'Plausible Analytics | Simple, privacy-friendly Google Analytics alternative'], ['/pricing', 'Pricing | Plausible Analytics'], ['/vs-google-analytics', 'Plausible vs Google Analytics'], ['/data-policy', 'Data Policy | Plausible Analytics']] }),
  S('github.com/plausible', 'owned', 'docs', { rel: 0.95, pos: 0.5, base: 0.1, aff: { 'use-case': 2, category: 1.5, brand: 0.8 }, mentions: true,
    pages: [['/analytics', 'plausible/analytics: Simple, open source, lightweight and privacy-friendly web analytics'], ['/community-edition', 'plausible/community-edition: self-hosting']] }),
  S('youtube.com/@plausibleanalytics', 'owned', 'video', { rel: 0.9, pos: 0.35, base: 0.04, aff: { brand: 3 }, mentions: true, pages: [['/videos', 'Plausible Analytics: how it works (video)']] }),
  // out of reach
  S('google.com', 'out-of-reach', 'vendor', { rel: 0.85, pos: 0.9, base: 0.45, aff: { alternative: 1.6, need: 1.2, comparison: 1.3, brand: 0.4 }, comps: ['Google Analytics'], pages: [['/analytics/', 'Google Analytics'], ['/analytics/analytics-4/', 'Google Analytics 4: set up and measure']] }),
  S('matomo.org', 'out-of-reach', 'vendor', { rel: 0.95, pos: 0.7, base: 0.35, aff: { comparison: 1.6, alternative: 1.5, 'use-case': 1.4, category: 1.4, brand: 0.3 }, comps: ['Matomo'], pages: [['/', 'Matomo: the Google Analytics alternative that protects your data'], ['/matomo-vs-plausible', 'Matomo vs Plausible']] }),
  S('usefathom.com', 'out-of-reach', 'vendor', { rel: 0.95, pos: 0.65, base: 0.25, aff: { comparison: 2, alternative: 1.3, budget: 1.2, brand: 0.3 }, comps: ['Fathom'], pages: [['/', 'Fathom Analytics: privacy-first website analytics'], ['/compare/plausible', 'Fathom vs Plausible']] }),
  S('simpleanalytics.com', 'out-of-reach', 'vendor', { rel: 0.95, pos: 0.6, base: 0.2, aff: { comparison: 1.8, alternative: 1.3, category: 1.2, brand: 0.2 }, comps: ['Simple Analytics'], pages: [['/', 'Simple Analytics: privacy-first analytics'], ['/plausible-alternative', 'The best Plausible alternative']] }),
  S('posthog.com', 'out-of-reach', 'vendor', { rel: 0.6, pos: 0.5, base: 0.12, aff: { 'use-case': 1.5, category: 1.5, alternative: 1.2 }, comps: ['PostHog'], pages: [['/blog/best-open-source-analytics-tools', 'The best open source analytics tools'], ['/', 'PostHog: product analytics']] }),
  S('mixpanel.com', 'out-of-reach', 'vendor', { rel: 0.4, pos: 0.4, base: 0.06, aff: { alternative: 1.4, category: 1.4 }, comps: ['Mixpanel'], pages: [['/', 'Mixpanel: product analytics']] }),
  S('wikipedia.org', 'out-of-reach', 'other', { rel: 0.55, pos: 0.85, base: 0.1, aff: { category: 2, comparison: 0.3, brand: 0.2 }, pages: [['/wiki/Web_analytics', 'Web analytics - Wikipedia'], ['/wiki/Matomo_(software)', 'Matomo (software) - Wikipedia']] }),
  S('ycombinator.com', 'out-of-reach', 'forum', { rel: 0.6, pos: 0.4, base: 0.1, aff: { alternative: 1.6, 'use-case': 1.4, brand: 1 }, trend: 'steady', pages: [['/item?id=22841122', 'Ask HN: What do you use for website analytics now?'], ['/item?id=31024599', 'Plausible Analytics: open source Google Analytics alternative']] }),
  // independent
  S('alternativeto.net', 'independent', 'directory', { rel: 0.85, fit: 0.55, pos: 0.78, base: 0.4, aff: { alternative: 2.2, comparison: 1.3, category: 1.2, need: 0.3, brand: 0.5 }, trend: 'steady', mentions: true, comps: ['Google Analytics', 'Matomo', 'Fathom'], owner: 'AlternativeTo AB', email: 'info@alternativeto.net', rec: true, affl: false, disc: false,
    pages: [['/software/google-analytics/', 'Google Analytics alternatives and similar software'], ['/software/plausible-analytics/', 'Plausible Analytics alternatives'], ['/category/business--commerce/web-analytics/', 'Best web analytics apps']], note: 'Directory run by a company. Lists software by alternatives, has a "submit software" page and no affiliate links yet.' }),
  S('g2.com', 'independent', 'review-site', { rel: 0.8, fit: 0.2, pos: 0.7, base: 0.3, aff: { comparison: 1.8, category: 1.6, brand: 1.6, budget: 1.2, need: 0.2 }, trend: 'steady', mentions: true, comps: ['Matomo', 'Fathom'], owner: 'G2, Inc.', rec: true, affl: false, disc: false,
    pages: [['/products/plausible-analytics/reviews', 'Plausible Analytics Reviews 2026'], ['/categories/web-analytics', 'Best Web Analytics Software'] ], note: 'Large paid-listing review marketplace. Partner program is for vendors, not for affiliates.' }),
  S('capterra.com', 'independent', 'review-site', { rel: 0.75, fit: 0.25, pos: 0.6, base: 0.28, aff: { comparison: 1.4, category: 1.7, budget: 1.4, brand: 1.5, need: 0.2 }, trend: 'fading', mentions: true, comps: ['Matomo'], owner: 'Gartner Digital Markets', rec: true, affl: false, disc: false,
    pages: [['/p/187444/Plausible-Analytics/', 'Plausible Analytics Reviews, Pricing'], ['/web-analytics-software/', 'Best Web Analytics Software 2026']], note: 'Pay-per-click vendor marketplace. No public affiliate scheme found.' }),
  S('trustradius.com', 'independent', 'review-site', { rel: 0.7, fit: 0.2, pos: 0.4, base: 0.12, aff: { category: 1.5, brand: 1.5, comparison: 1.2 }, trend: 'fading', owner: 'TrustRadius', rec: true, affl: false, disc: false,
    pages: [['/products/plausible-analytics/reviews', 'Plausible Analytics Reviews 2026']], note: 'Vendor review marketplace, vendor-paid.' }),
  S('privacyguides.org', 'independent', 'directory', { rel: 0.9, fit: 0.65, pos: 0.7, base: 0.28, aff: { need: 1.8, alternative: 1.6, category: 1.5, 'use-case': 1.4, comparison: 0.8, budget: 0.5 }, trend: 'rising', mentions: true, comps: ['Matomo', 'Google Analytics'], owner: 'Privacy Guides community', email: 'team@privacyguides.org', rec: true, affl: false, disc: true,
    pages: [['/en/tools/#analytics', 'Privacy Tools: analytics'], ['/en/', 'Privacy Guides']], note: 'Volunteer project, accepts suggestions but its policy bans paid placement and affiliate links.' }),
  S('stackshare.io', 'independent', 'directory', { rel: 0.65, fit: 0.35, pos: 0.4, base: 0.12, aff: { comparison: 1.8, category: 1.4, brand: 1.2 }, trend: 'steady', mentions: true, comps: ['Matomo', 'Google Analytics'], owner: 'StackShare', rec: true, affl: false, disc: false,
    pages: [['/plausible-analytics', 'Plausible Analytics: reviews and alternatives'], ['/stackups/matomo-vs-plausible-analytics', 'Matomo vs Plausible Analytics']], note: 'Developer tool directory. No affiliate links found.' }),
  S('producthunt.com', 'independent', 'directory', { rel: 0.6, fit: 0.3, pos: 0.45, base: 0.12, aff: { brand: 1.6, alternative: 1.4, category: 1.2 }, trend: 'steady', mentions: true, owner: 'Product Hunt', rec: true, affl: false, disc: false,
    pages: [['/products/plausible-analytics', 'Plausible Analytics: Simple, privacy-friendly Google Analytics alternative'], ['/topics/analytics', 'Best analytics products']], note: 'Launch platform. No partner program.' }),
  S('indiehackers.com', 'independent', 'forum', { rel: 0.7, fit: 0.4, pos: 0.55, base: 0.18, aff: { budget: 1.8, need: 1.3, 'use-case': 1.3, alternative: 1.4, brand: 1.2 }, trend: 'rising', mentions: true, owner: 'Stripe (Indie Hackers)', email: 'hello@indiehackers.com', rec: true, affl: false, disc: false,
    pages: [['/post/what-analytics-do-you-use-5c1e3f', 'What analytics do you use for your side projects?'], ['/product/plausible-analytics', 'Plausible Analytics on Indie Hackers']], note: 'Community forum with product pages. Partnership inquiries go through a contact form.' }),
  S('reddit.com/r/selfhosted', 'independent', 'forum', { rel: 0.6, fit: 0.1, pos: 0.5, base: 0.16, aff: { 'use-case': 2.2, category: 1.3, alternative: 1.4, need: 0.8 }, trend: 'steady', mentions: true, comps: ['Matomo'], owner: 'Reddit community', rec: true, affl: false, disc: false,
    pages: [['/comments/x1y2z3/selfhosted_analytics_what_do_you_run', 'Self-hosted analytics: what do you run?'], ['/comments/n4o5p6/plausible_ce_experience', 'Plausible CE after six months']], note: 'Moderated community. Self-promotion and affiliate links are against the rules.' }),
  S('dev.to/privacydev', 'independent', 'blog', { rel: 0.85, fit: 0.7, pos: 0.4, base: 0.1, aff: { 'use-case': 2, need: 1.4, alternative: 1.3, category: 1 }, trend: 'rising', mentions: true, comps: ['Google Analytics'], owner: 'Marta Kowalska', email: 'marta@privacydev.example', rec: true, affl: true, disc: true,
    pages: [['/replacing-google-analytics-in-nextjs', 'Replacing Google Analytics in Next.js with a cookieless tool'], ['/gdpr-friendly-stack-for-indie-devs', 'A GDPR-friendly stack for indie devs']], note: 'Developer blog by one named author. Uses affiliate links and says so in a footer.' }),
  S('growthlines.substack.com', 'independent', 'newsletter', { rel: 0.85, fit: 0.82, pos: 0.45, base: 0.1, aff: { budget: 1.6, need: 1.6, alternative: 1.5, 'use-case': 1.2, category: 1.2 }, trend: 'rising', mentions: true, comps: ['Fathom', 'Google Analytics'], owner: 'Jonas Berg', email: 'jonas@growthlines.example', rec: true, affl: true, disc: true,
    pages: [['/p/the-analytics-stack-under-50-a-month', 'The analytics stack for under 50 a month'], ['/p/leaving-google-analytics', 'Leaving Google Analytics: what I measured']], note: 'Newsletter for bootstrapped marketers by one named author. Recommends tools with disclosed affiliate links.' }),
  S('smashingmagazine.com', 'independent', 'blog', { rel: 0.6, fit: 0.45, pos: 0.55, base: 0.1, aff: { 'use-case': 1.6, category: 1.5, need: 1.2 }, trend: 'steady', owner: 'Smashing Magazine', email: 'hello@smashingmagazine.example', rec: false, affl: false, disc: false,
    pages: [['/2023/05/privacy-friendly-analytics/', 'Privacy-friendly analytics for web developers']], note: 'Editorial magazine. Sponsored posts only, no affiliate programs found.' }),
  S('cookie-script.com', 'independent', 'blog', { rel: 0.7, fit: 0.55, pos: 0.35, base: 0.1, aff: { need: 1.8, 'use-case': 1.5, category: 1.1 }, trend: 'fading', comps: ['Google Analytics'], owner: 'Cookie-Script', email: 'support@cookie-script.example', rec: true, affl: true, disc: false,
    pages: [['/blog/cookieless-analytics-tools.html', 'Cookieless analytics tools for GDPR compliance']], note: 'Consent-tool vendor with a blog. Has affiliate links in posts and does not disclose them.' }),
  S('termly.io', 'independent', 'blog', { rel: 0.6, fit: 0.5, pos: 0.4, base: 0.1, aff: { need: 1.6, 'use-case': 1.3, category: 1.1 }, trend: 'steady', owner: 'Termly', rec: true, affl: true, disc: true,
    pages: [['/resources/articles/google-analytics-alternatives/', 'Google Analytics alternatives for privacy compliance']], note: 'Compliance software vendor blog. Runs a public referral program and discloses it.' }),
  S('privacytools.example', 'independent', 'directory', { rel: 0.75, fit: 0.45, pos: 0.3, base: 0.07, aff: { need: 1.5, category: 1.3 }, trend: 'new', owner: undefined, rec: true, affl: false, disc: false,
    pages: [['/analytics', 'Analytics tools that respect privacy']], note: 'Small directory with no named owner and no contact page.' }),
  S('websitebuilderexpert.com', 'independent', 'comparison-site', { rel: 0.65, fit: 0.75, pos: 0.5, base: 0.15, aff: { budget: 1.6, comparison: 1.5, category: 1.4, brand: 1 }, trend: 'steady', mentions: true, comps: ['Fathom', 'Matomo'], owner: 'Hosting & tools review team', email: 'partners@websitebuilderexpert.example', rec: true, affl: true, disc: true,
    pages: [['/website-analytics-tools/', 'Best website analytics tools in 2026'], ['/plausible-analytics-review/', 'Plausible Analytics review']], note: 'Comparison site that already earns commissions and states it on every page.' }),
  S('saasworthy.com', 'independent', 'review-site', { rel: 0.7, fit: 0.5, pos: 0.35, base: 0.1, aff: { brand: 1.8, comparison: 1.4, budget: 1.4 }, trend: 'new', mentions: true, owner: 'SaaSworthy', email: 'contact@saasworthy.example', rec: true, affl: true, disc: false,
    pages: [['/product/plausible-analytics', 'Plausible Analytics pricing, features, reviews']], note: 'Review marketplace with affiliate-style outbound links, no disclosure text found.' }),
  S('wpbeginner.com', 'independent', 'blog', { rel: 0.55, fit: 0.6, pos: 0.5, base: 0.1, aff: { need: 1.4, 'use-case': 1.6, budget: 1.3 }, trend: 'steady', owner: 'Awesome Motive', email: 'press@wpbeginner.example', rec: true, affl: true, disc: true,
    pages: [['/beginners-guide/best-google-analytics-alternatives/', 'Best Google Analytics alternatives for WordPress']], note: 'WordPress how-to publisher. Discloses affiliate links in a top banner.' }),
  S('youtube.com/@websitelearners', 'independent', 'video', { rel: 0.75, fit: 0.62, pos: 0.4, base: 0.08, aff: { need: 1.5, comparison: 1.5, budget: 1.4 }, trend: 'oneoff', mentions: true, owner: 'Cheryl Okafor', email: 'collabs@websitelearners.example', rec: true, affl: true, disc: true,
    pages: [['/watch?v=Zq3kLm9TxV8', 'I replaced Google Analytics with Plausible (full setup)']], note: 'Channel by one named creator. Puts affiliate links in video descriptions with a disclosure line.' }),
  S('medium.com/@sara.lindqvist', 'independent', 'blog', { rel: 0.8, fit: 0.58, pos: 0.35, base: 0.08, aff: { alternative: 1.6, need: 1.4, 'use-case': 1.2 }, trend: 'fading', mentions: true, comps: ['Google Analytics'], owner: 'Sara Lindqvist', email: 'sara@lindqvist.example', rec: true, affl: false, disc: false,
    pages: [['/why-i-dropped-google-analytics', 'Why I dropped Google Analytics after 10 years']], note: 'Personal blog by one named author, posts irregularly, no affiliate links.' }),
  S('selfh.st', 'independent', 'newsletter', { rel: 0.7, fit: 0.6, pos: 0.4, base: 0.08, aff: { 'use-case': 2, category: 1.2, alternative: 1 }, trend: 'steady', comps: ['Matomo'], owner: 'Ethan Sholly', email: 'ethan@selfh.example', rec: true, affl: true, disc: true,
    pages: [['/weekly/2026-04-18', 'Self-Host Weekly: web analytics edition'], ['/2025/plausible-ce', 'Plausible Community Edition review']], note: 'Weekly newsletter by one named author. Uses sponsorship and disclosed affiliate links.' }),
  S('techradar.com', 'independent', 'news', { rel: 0.55, fit: 0.2, pos: 0.65, base: 0.12, aff: { category: 1.8, budget: 1.2, comparison: 0.9 }, trend: 'steady', owner: 'Future plc', rec: true, affl: true, disc: true,
    pages: [['/best/best-web-analytics-tools', 'Best web analytics tools of 2026']], note: 'Large publisher. Affiliate links are managed centrally by the publisher, not by authors.' }),
  S('indiehackersdigest.beehiiv.com', 'independent', 'newsletter', { rel: 0.6, fit: 0.5, pos: 0.3, base: 0.05, aff: { budget: 1.6, brand: 1.4 }, trend: 'new', owner: 'Tobias Reyes', rec: true, affl: false, disc: false,
    pages: [['/p/tools-we-pay-for', 'Tools we pay for: analytics edition']], note: 'Small newsletter, one named author, no affiliate links yet.' }),
  S('hostingpill.com', 'independent', 'comparison-site', { rel: 0.5, fit: 0.66, pos: 0.3, base: 0.07, aff: { budget: 2, comparison: 1.3 }, trend: 'oneoff', owner: 'HostingPill editors', email: 'hi@hostingpill.example', rec: true, affl: true, disc: false,
    pages: [['/cheap-analytics-tools', 'Cheap analytics tools for tiny budgets']], note: 'Comparison site with affiliate links and no disclosure text found.' }),
];

// ---------- deterministic randomness ----------

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function trendMul(trend, d, n) {
  const x = n > 1 ? d / (n - 1) : 1;
  switch (trend) {
    case 'rising': return 0.2 + 1.7 * x;
    case 'fading': return 1.8 - 1.7 * x;
    case 'new': return d >= n - 3 ? 1.6 : 0;
    case 'oneoff': return d === Math.floor(n / 2) - 1 ? 3 : 0;
    default: return 1;
  }
}

const round1 = (x) => Math.round(x * 10) / 10;
const round2 = (x) => Math.round(x * 100) / 100;
const pct = (x) => `${Math.round(x * 100)}%`;
const hostOf = (domain) => domain.split('/')[0];
const urlFor = (def, page) => {
  const host = hostOf(def.domain);
  const base = def.domain.includes('/') ? `https://${host}/${def.domain.split('/').slice(1).join('/')}` : `https://${host}`;
  const withWww = ['plausible.io', 'matomo.org', 'usefathom.com', 'google.com', 'wikipedia.org'].includes(def.domain);
  const root = def.domain.endsWith('wikipedia.org') ? 'https://en.wikipedia.org' : def.domain === 'ycombinator.com' ? 'https://news.ycombinator.com' : def.domain === 'google.com' ? 'https://marketingplatform.google.com' : withWww ? `https://${host}` : base;
  return `${root}${page[0]}`;
};

// ---------- simulation ----------

/**
 * @param {{queryCount?: number, sourceDomains?: string[], density?: number, method?: string, seed?: number, focus?: object}} cfg
 */
export function buildSimulation(cfg = {}) {
  const { queryCount = 24, sourceDomains, density = 1, method = 'time-machine', seed = 7, focus, decisionLimit = Infinity, customerWins = true, defs: customDefs, dates: customDates, queries: customQueries, allDecisions = false } = cfg;
  const DATES = customDates || ALL_DATES;
  const rand = rng(seed);
  const queries = customQueries || QUERIES.slice(0, queryCount);
  const defs = customDefs || (sourceDomains ? SOURCE_DEFS.filter((d) => sourceDomains.includes(d.domain)) : SOURCE_DEFS);
  const runs = [];
  let failed = 0;
  let empty = 0;
  const failAt = new Set(queryCount >= 24 ? ['q07|2026-02-03', 'q19|2026-06-03'] : []);

  for (const q of queries) {
    DATES.forEach((asOf, di) => {
      if (failAt.has(`${q.id}|${asOf}`)) {
        failed++;
        runs.push({ queryId: q.id, asOf, method, hits: [], error: 'Keenable search timed out after 3 attempts' });
        return;
      }
      const picked = [];
      for (const def of defs) {
        let p = def.base * (def.aff[q.intent] ?? 0.7) * trendMul(def.trend, di, DATES.length) * density;
        if (focus) {
          p *= focus.sourceKinds?.[def.kind] ?? 1;
          // Sources that sold in the parent round are found more often.
          if (focus.basedOn?.some((b) => b.domain === def.domain && b.conversions > 0)) p *= 1.5;
        }
        if (rand() < Math.min(0.95, p)) picked.push({ def, key: def.pos + rand() * 0.7 });
      }
      picked.sort((a, b) => b.key - a.key);
      const hits = picked.slice(0, 10).map(({ def }, i) => {
        const page = def.pages[Math.floor(rand() * def.pages.length)] || ['/', def.domain];
        const url = urlFor(def, page);
        const published = `${DATES[Math.max(0, di - Math.floor(rand() * 5))].slice(0, 7)}-${String(1 + Math.floor(rand() * 27)).padStart(2, '0')}`;
        return {
          rank: i + 1,
          url,
          domain: def.domain,
          title: page[1],
          snippet: `${page[1]}. ${q.intent === 'brand' ? 'Details, pricing and what users say.' : 'A practical look at privacy-friendly analytics and how to switch.'}`,
          publishedAt: published,
          acquiredAt: asOf,
        };
      });
      if (!hits.length) empty++;
      runs.push({ queryId: q.id, asOf, method, hits });
    });
  }

  const planned = queries.length * DATES.length;
  const notes =
    method === 'time-machine'
      ? ['Demo fixture: results are generated for the mock API, not fetched from Keenable.', 'All searches used Keenable Time Machine, the web as captured on each date.']
      : [
          'Demo fixture: results are generated for the mock API, not fetched from Keenable.',
          'Time Machine is not enabled for this key. Searches used a normal search limited to pages published before each date (published-before). Older months are less reliable.',
          `Only ${queries.length} questions ran and ${empty} of ${planned} searches returned nothing, so rankings rest on few observations.`,
        ];
  if (failed) notes.push(`${failed} of ${planned} searches failed and are left out. They are listed as errors in the runs.`);
  const done = planned - failed;
  return {
    profile: PROFILE,
    queries,
    dates: DATES.slice(),
    runs,
    stats: { planned, done, failed, empty, byMethod: { [method]: done } },
    notes,
    ...(focus ? { focus } : {}),
    decisions: buildDecisions({ queries, dates: DATES, runs }, { limit: decisionLimit, customerWins, defs, allDecisions }),
  };
}

// ---------- agent decisions ----------

const PRODUCTS = [
  { product: 'Matomo', domain: 'matomo.org' },
  { product: 'Fathom', domain: 'usefathom.com' },
  { product: 'Google Analytics', domain: 'google.com' },
  { product: 'Simple Analytics', domain: 'simpleanalytics.com' },
];
const CUSTOMER = { product: 'Plausible', domain: 'plausible.io' };

const WHY = {
  directory: 'Listed the alternatives side by side, which gave a shortlist.',
  'review-site': 'Review scores and pricing helped compare the options.',
  forum: 'Real users described what they run and why.',
  blog: 'A named author explained the trade-offs from experience.',
  newsletter: 'A curated recommendation with a reason for each tool.',
  'comparison-site': 'A comparison table with prices made the cheapest option clear.',
  vendor: 'The vendor page stated features and pricing directly.',
  video: 'A walkthrough showed the setup effort.',
  news: 'A roundup ranked the tools by use case.',
  docs: 'Documentation confirmed what the tool collects and how it runs.',
  other: 'Background on what the tools do.',
};

const REASONING = [
  (c, o) => `${c} came up in most of the pages I read, with a clear price and no consent banner needed. ${o} looked heavier for what was asked.`,
  (c, o) => `The directories and the blog agreed that ${c} fits this need best. I kept ${o} as the fallback.`,
  (c) => `Two pages recommended ${c} for exactly this use case, so I would start there.`,
  (c, o) => `${c} was the simplest to set up according to the pages I read. ${o} needs more work to run.`,
];

export function buildDecisions(sim, { limit = Infinity, customerWins = true, defs = SOURCE_DEFS, allDecisions = false } = {}) {
  const latest = sim.dates[sim.dates.length - 1];
  const kinds = Object.fromEntries(defs.map((d) => [d.domain, d.kind]));
  const out = [];
  for (const q of sim.queries) {
    if ((q.intent === 'brand' && !allDecisions) || out.length >= limit) continue;
    const run = sim.runs.find((r) => r.queryId === q.id && r.asOf === latest);
    if (!run || run.error || !run.hits.length) continue;
    const i = out.length;
    const hits = run.hits.slice(0, 5);
    const isNull = customerWins && i === 19;
    const chosenIsCustomer = customerWins && i % 3 === 0 && i < 18;
    const considersCustomer = chosenIsCustomer || (customerWins && i % 3 === 1 && i < 18);
    const rival = PRODUCTS[i % PRODUCTS.length];
    const others = [1, 2, 3].map((k) => PRODUCTS[(i + k) % PRODUCTS.length]);
    const chosen = isNull ? null : chosenIsCustomer ? CUSTOMER : rival;
    let considered = [...(considersCustomer ? [CUSTOMER] : []), ...(chosen && !chosenIsCustomer ? [chosen] : []), ...others];
    considered = [...new Set(considered)].slice(0, 2 + (i % 3));
    if (chosen && !considered.includes(chosen)) considered[considered.length - 1] = chosen;
    const seen = new Set();
    const citations = [];
    for (const h of hits) {
      if (seen.has(h.domain) || citations.length >= 1 + (i % 3)) continue;
      seen.add(h.domain);
      citations.push({ url: h.url, domain: h.domain, why: WHY[kinds[h.domain]] || WHY.other });
    }
    const alt = (considered.find((c) => c !== chosen) || { product: 'the others' }).product;
    out.push({
      queryId: q.id,
      asOf: latest,
      readUrls: hits.map((h) => h.url),
      considered: considered.map((c) => c.product),
      chosenProduct: chosen ? chosen.product : null,
      chosenDomain: chosen ? chosen.domain : null,
      customerConsidered: considered.includes(CUSTOMER),
      customerChosen: chosenIsCustomer,
      citations,
      reasoning: chosen
        ? REASONING[i % REASONING.length](chosen.product, alt)
        : 'The pages I read were mostly general lists and did not say which tool fits this question, so I would not buy yet and would look for a hands-on review first.',
    });
  }
  return out;
}

// ---------- ranking ----------

const BASE_WEIGHTS = { reach: 0.2, position: 0.17, persistence: 0.13, relevance: 0.17, partnerFit: 0.15, influence: 0.18 };
const SALES_WEIGHTS = { reach: 0.15, position: 0.12, persistence: 0.08, relevance: 0.12, partnerFit: 0.12, sales: 0.2, influence: 0.21 };
const OLD_BASE = { reach: 0.25, position: 0.2, persistence: 0.15, relevance: 0.2, partnerFit: 0.2 };
const OLD_SALES = { reach: 0.2, position: 0.15, persistence: 0.1, relevance: 0.15, partnerFit: 0.15, sales: 0.25 };

function trendOf(timeline) {
  const n = timeline.length;
  const dates = timeline.filter((x) => x > 0).length;
  if (dates <= 1 && timeline.reduce((a, b) => a + b, 0) <= 3) return dates === 0 ? 'one-off' : timeline.findIndex((x) => x > 0) >= n - 3 ? 'new' : 'one-off';
  const first = timeline.findIndex((x) => x > 0);
  if (first >= n - 3) return 'new';
  const half = Math.floor(n / 2);
  const a = timeline.slice(0, half).reduce((x, y) => x + y, 0);
  const b = timeline.slice(half).reduce((x, y) => x + y, 0);
  if (b > a * 1.5) return 'rising';
  if (b < a * 0.6) return 'fading';
  return 'steady';
}

function weightsLine(w) {
  return Object.entries(w).map(([k, v]) => `${k} ${pct(v)}`).join(', ');
}

/**
 * Derives a RankingResult from a simulation. `sales` is AffiliateSales[] (with `domain`), optional.
 */
export function rankSources(sim, sales, defs = SOURCE_DEFS) {
  const hasDecisions = Boolean(sim.decisions && sim.decisions.length);
  const withSales = Boolean(sales && sales.length);
  const weights = hasDecisions ? (withSales ? SALES_WEIGHTS : BASE_WEIGHTS) : withSales ? OLD_SALES : OLD_BASE;
  const citedBy = {};
  for (const d of sim.decisions || []) for (const dom of new Set(d.citations.map((c) => c.domain))) citedBy[dom] = (citedBy[dom] || 0) + 1;
  const maxCited = Math.max(1, ...Object.values(citedBy));
  const nq = sim.queries.length;
  const nd = sim.dates.length;
  const qById = Object.fromEntries(sim.queries.map((q) => [q.id, q]));
  const by = new Map();
  let totalSearches = 0;
  for (const run of sim.runs) {
    if (run.error) continue;
    totalSearches++;
    for (const hit of run.hits) {
      if (!by.has(hit.domain)) by.set(hit.domain, []);
      by.get(hit.domain).push({ run, hit });
    }
  }
  const maxConv = Math.max(1, ...(sales || []).map((s) => s.conversions));
  const salesByDomain = Object.fromEntries((sales || []).filter((s) => s.domain).map((s) => [s.domain, s]));
  const sources = [];

  for (const def of defs) {
    const apps = by.get(def.domain);
    if (!apps || !apps.length) continue;
    const queriesHit = new Set(apps.map((a) => a.run.queryId)).size;
    const timeline = sim.dates.map((d) => apps.filter((a) => a.run.asOf === d).length);
    const dates = timeline.filter((x) => x > 0).length;
    const ranks = apps.map((a) => a.hit.rank);
    const avgRank = round1(ranks.reduce((a, b) => a + b, 0) / ranks.length);
    const position = round2(apps.reduce((a, x) => a + (11 - x.hit.rank) / 10, 0) / apps.length);
    const reach = round2(queriesHit / nq);
    const persistence = round2(dates / nd);
    const seenDates = sim.dates.filter((_, i) => timeline[i] > 0);
    const trend = trendOf(timeline);
    const ps =
      def.cls === 'independent'
        ? {
            hasIdentifiableOwner: Boolean(def.owner),
            ...(def.owner ? { ownerName: def.owner } : {}),
            ...(def.email ? { contactEmail: def.email } : {}),
            ...(def.email ? { contactUrl: `https://${hostOf(def.domain)}/contact` } : {}),
            recommendsProducts: Boolean(def.rec),
            usesAffiliateLinks: Boolean(def.affl),
            disclosesAffiliation: Boolean(def.disc),
            note: def.note,
          }
        : undefined;
    const sale = salesByDomain[def.domain];
    const metrics = {
      appearances: apps.length,
      reach,
      queriesHit,
      avgRank,
      bestRank: Math.min(...ranks),
      position,
      persistence,
      trend,
      timeline,
      firstSeen: seenDates[0],
      lastSeen: seenDates[seenDates.length - 1],
      relevance: def.rel,
      mentionsCustomer: Boolean(def.mentions),
      mentionsCompetitors: def.comps,
      partnerFit: def.cls === 'independent' ? def.fit : 0,
      ...(ps ? { partnerSignals: ps } : {}),
      ...(hasDecisions ? { citedIn: citedBy[def.domain] || 0 } : {}),
      ...(sale
        ? { sales: { clicks: sale.clicks, conversions: sale.conversions, earningsCents: sale.earningsCents, currency: sale.currency, testData: true } }
        : {}),
    };

    const evidence = apps
      .map(({ run, hit }) => ({ queryId: run.queryId, queryText: qById[run.queryId].text, asOf: run.asOf, rank: hit.rank, url: hit.url, title: hit.title }))
      .sort((a, b) => (a.asOf < b.asOf ? 1 : a.asOf > b.asOf ? -1 : a.queryId.localeCompare(b.queryId)));
    const pageMap = new Map();
    for (const e of evidence) {
      const p = pageMap.get(e.url) || { url: e.url, title: e.title, appearances: 0 };
      p.appearances++;
      pageMap.set(e.url, p);
    }
    const topPages = [...pageMap.values()].sort((a, b) => b.appearances - a.appearances).slice(0, 3);

    let score = 0;
    let breakdown = [];
    let reasons = [];
    let offer;
    if (def.cls === 'independent') {
      const values = { reach, position, persistence, relevance: def.rel, partnerFit: def.fit, sales: sale ? round2(sale.conversions / maxConv) : 0, influence: round2((citedBy[def.domain] || 0) / maxCited) };
      const explain = {
        reach: `Appeared in ${queriesHit} of ${nq} simulated questions (${pct(reach)}).`,
        position: `Mean rank ${avgRank}, which is ${pct(position)} of the way to the top.`,
        persistence: `Showed up in ${dates} of ${nd} monthly snapshots (${pct(persistence)}).`,
        relevance: `Writes about ${PROFILE.category}: relevance ${def.rel}.`,
        partnerFit: def.fit >= 0.6 ? `Looks like a realistic partner (fit ${def.fit}): ${ps.hasIdentifiableOwner ? 'named owner' : 'no named owner'}, ${ps.disclosesAffiliation ? 'discloses affiliation' : 'no disclosure'}.` : `Partner fit is ${def.fit}: ${def.note}`,
        influence: citedBy[def.domain] ? `Cited in ${citedBy[def.domain]} of ${sim.decisions.length} simulated purchases, so it shaped what the agent bought.` : 'No simulated purchase cited it.',
        sales: sale ? `${sale.conversions} test sale${sale.conversions === 1 ? '' : 's'} through its link (${(sale.earningsCents / 100).toFixed(2)} ${sale.currency}), the best result among invited sources is ${maxConv}.` : 'No sales through this source yet.',
      };
      breakdown = Object.entries(weights).map(([factor, weight]) => ({
        factor,
        weight,
        value: values[factor],
        points: round1(weight * values[factor] * 100),
        explanation: explain[factor],
      }));
      score = round1(breakdown.reduce((a, f) => a + f.points, 0));
      reasons = [
        `Appears in ${pct(reach)} of the questions agents ask, best rank ${Math.min(...ranks)}.`,
        { rising: 'Its presence is growing month by month.', steady: 'It has been a steady presence across the year.', fading: 'It was strong earlier in the year and is fading.', new: 'It only started showing up in the last few months.', 'one-off': 'It showed up in one snapshot only, so treat it as a weak signal.' }[trend],
        def.mentions ? `It already mentions Plausible${def.comps.length ? `, next to ${def.comps.join(' and ')}` : ''}.` : `It does not mention Plausible yet${def.comps.length ? ` but covers ${def.comps.join(' and ')}` : ''}.`,
        sale ? `Its audience bought: ${sale.conversions} test sales so far.` : ps.note,
      ].slice(0, sale || def.fit >= 0.4 ? 4 : 3);
      if (def.offer === undefined ? def.fit >= 0.3 : def.offer) {
        const tier = score >= 55 ? 'gold' : score >= 42 ? 'silver' : 'bronze';
        offer = {
          tier,
          commissionPct: tier === 'gold' ? 30 : tier === 'silver' ? 20 : 10,
          reasoning: `${tier[0].toUpperCase() + tier.slice(1)} tier because the score is ${score}: ${
            tier === 'gold' ? 'wide reach and a high partner fit' : tier === 'silver' ? 'solid reach with a moderate partner fit' : 'it is visible but a weaker partner or a thin record'
          }. ${ps.usesAffiliateLinks && !ps.disclosesAffiliation ? 'It uses affiliate links without disclosure, so ask for disclosure as a condition.' : 'This is advice only; CREEM sets the real rate on the program.'}`,
        };
      }
    }
    sources.push({
      domain: def.domain,
      class: def.cls,
      classReason:
        def.cls === 'owned'
          ? `${def.domain} is one of the customer's own properties.`
          : def.cls === 'out-of-reach'
            ? def.comps.length
              ? `Competitor (${def.comps[0]}): will not partner with the customer.`
              : 'Reference or community source nobody can buy into.'
            : 'Independent publisher the customer does not control.',
      kind: def.kind,
      metrics,
      score,
      breakdown,
      reasons,
      evidence,
      topPages,
      ...(offer ? { offer } : {}),
    });
  }

  const classOrder = { independent: 0, owned: 1, 'out-of-reach': 2 };
  sources.sort((a, b) => classOrder[a.class] - classOrder[b.class] || b.score - a.score || b.metrics.appearances - a.metrics.appearances);

  return { visibility: visibilityOf(sim, sources, totalSearches, sim.decisions, defs), sources, ownedAdvice: sim.runs.length >= 200 ? OWNED_ADVICE : [], weights, notes: rankNotes(sim, sources, weights, sales) };
}

function rankNotes(sim, sources, weights, sales) {
  const independent = sources.filter((s) => s.class === 'independent').length;
  const notes = [`Scored ${independent} independent sources with weights: ${weightsLine(weights)}.`];
  if (sales && sales.length) notes.push('The sales factor comes from test data made by the app, not from real sales.');
  if (sim.stats.byMethod['published-before']) notes.push('Persistence and trend are weaker here because searches used published-before, not Time Machine.');
  if (independent < 12) notes.push(`Only ${independent} independent sources were found. Offers are given only where partner fit is plausible.`);
  if (independent >= 12) notes.push(`Read ${Math.min(60, independent * 2)} source pages to judge partner fit.`);
  // Sources that all stopped appearing after the same date.
  const lastSeen = {};
  for (const s of sources) if (s.class === 'independent' && s.metrics.lastSeen && s.metrics.lastSeen !== sim.dates[sim.dates.length - 1]) lastSeen[s.metrics.lastSeen] = (lastSeen[s.metrics.lastSeen] || 0) + 1;
  const [gone] = Object.entries(lastSeen).sort((a, b) => b[1] - a[1]);
  if (gone && gone[1] >= 2) notes.push(`${gone[1]} sources stopped appearing after ${gone[0]}.`);
  return notes;
}

function visibilityOf(sim, sources, totalSearches, decisions, defs = SOURCE_DEFS) {
  const ownedDomains = new Set(sources.filter((s) => s.class === 'owned').map((s) => s.domain));
  const okRuns = sim.runs.filter((r) => !r.error);
  const hasOwned = (r) => r.hits.some((h) => ownedDomains.has(h.domain));
  const ownedRuns = okRuns.filter(hasOwned);
  const qById = Object.fromEntries(sim.queries.map((q) => [q.id, q]));
  const intents = [...new Set(sim.queries.map((q) => q.intent))];
  const share = (n, d) => (d ? round2(n / d) : 0);
  const byClass = { owned: 0, independent: 0, 'out-of-reach': 0 };
  const classOf = Object.fromEntries(sources.map((s) => [s.domain, s.class]));
  let hitsTotal = 0;
  for (const r of okRuns) for (const h of r.hits) { byClass[classOf[h.domain]]++; hitsTotal++; }
  for (const k of Object.keys(byClass)) byClass[k] = share(byClass[k], hitsTotal);
  const compCount = {};
  for (const r of okRuns) for (const d of new Set(r.hits.map((h) => h.domain))) if (classOf[d] === 'out-of-reach' && defs.find((x) => x.domain === d)?.comps.length) compCount[d] = (compCount[d] || 0) + 1;
  const topCompetitors = Object.entries(compCount).map(([domain, n]) => ({ domain, share: share(n, okRuns.length) })).sort((a, b) => b.share - a.share).slice(0, 5);
  const avgOwnedRank = ownedRuns.length
    ? round1(ownedRuns.reduce((a, r) => a + Math.min(...r.hits.filter((h) => ownedDomains.has(h.domain)).map((h) => h.rank)), 0) / ownedRuns.length)
    : null;
  const ownedShare = share(ownedRuns.length, okRuns.length);
  const byIntent = intents.map((intent) => {
    const rs = okRuns.filter((r) => qById[r.queryId].intent === intent);
    return { intent, ownedShare: share(rs.filter(hasOwned).length, rs.length), searches: rs.length };
  });
  const weakest = [...byIntent].filter((x) => x.searches).sort((a, b) => a.ownedShare - b.ownedShare)[0];
  const top = topCompetitors[0];
  let purchases;
  if (decisions && decisions.length) {
    const counts = new Map();
    const neutral = decisions.filter((d) => !(qById[d.queryId] && qById[d.queryId].namesProduct));
    for (const d of neutral) {
      if (!d.chosenProduct) continue;
      const c = counts.get(d.chosenProduct) || { product: d.chosenProduct, domain: d.chosenDomain, count: 0 };
      c.count++;
      counts.set(d.chosenProduct, c);
    }
    const topChosen = [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 5);
    const total = neutral.length;
    const considered = neutral.filter((d) => d.customerConsidered).length;
    const chosen = neutral.filter((d) => d.customerChosen).length;
    purchases = {
      total,
      customerConsidered: considered,
      customerChosen: chosen,
      topChosen,
      summary: `Across ${total} simulated purchases, Plausible was considered in ${considered} and chosen in ${chosen}.${topChosen[0] && topChosen[0].product !== 'Plausible' ? ` ${topChosen[0].product} was chosen most often (${topChosen[0].count}).` : ''}`,
    };
  }
  return {
    ...(purchases ? { purchases } : {}),
    ownedShare,
    avgOwnedRank,
    byDate: sim.dates.map((asOf) => {
      const rs = okRuns.filter((r) => r.asOf === asOf);
      return { asOf, ownedShare: share(rs.filter(hasOwned).length, rs.length) };
    }),
    byIntent,
    byClass,
    topCompetitors,
    summary: totalSearches
      ? `Plausible's own pages appear in ${pct(ownedShare)} of ${totalSearches} simulated searches${avgOwnedRank ? `, at an average rank of ${avgOwnedRank}` : ''}. ${
          top ? `${top.domain} appears more often (${pct(top.share)}). ` : ''
        }${weakest ? `Visibility is weakest for "${weakest.intent}" questions (${pct(weakest.ownedShare)}).` : ''}`
      : 'No searches completed, so there is nothing to measure.',
  };
}

const OWNED_ADVICE = [
  { url: 'https://plausible.io/pricing', issue: 'Price is hard to find from budget questions', advice: 'Add a plain "from 9 EUR per month for 10k pageviews" sentence and a small table at the top of the pricing page. Agents answering budget questions quote pages that state the number in text.', evidence: ['cheap analytics tool under 10 euro a month', 'free website analytics for a hobby project'] },
  { url: 'https://plausible.io/vs-google-analytics', issue: 'No page answers "alternative to Matomo"', advice: 'Publish a Matomo comparison next to the Google Analytics one. Matomo and Fathom own these searches with their own comparison pages.', evidence: ['matomo alternative that is easier to set up', 'matomo vs plausible for GDPR compliance'] },
  { url: '', issue: 'Missing page: GDPR without a consent banner', advice: 'Write one page that states which data is collected, why no consent is needed, and cites the regulator guidance. Today third-party blogs answer this question for you.', evidence: ['website analytics without a cookie consent banner', 'GDPR compliant analytics for a small SaaS landing page'] },
  { url: 'https://github.com/plausible/analytics', issue: 'Self-hosting questions land on community threads', advice: 'Add a short "self-host in 5 minutes" section with the docker command to the README. Threads on r/selfhosted currently answer for you and mention Matomo first.', evidence: ['self-hosted analytics for a homelab with docker'] },
];

// ---------- sales and focus ----------

/** Domains that get sales in the mock: mid-ranked sources, so the re-rank visibly moves them. */
export const SALES_DOMAINS = ['wpbeginner.com', 'selfh.st'];

export function makeSales(domains = SALES_DOMAINS, mode = 'demo') {
  const demo = mode !== 'creem';
  const specs = [
    { name: 'Awesome Motive', clicks: 41, conversions: 6, cents: 1620, code: 'WPB-8F2K' },
    { name: 'Ethan Sholly', clicks: 28, conversions: 3, cents: 810, code: 'SELFH-4XQ7' },
  ];
  // The first two invited sources convert; any others got no clicks.
  return domains.map((domain, i) => {
    const base = i < 2 ? specs[i] : { name: domain, clicks: 0, conversions: 0, cents: 0 };
    const label = domain.split('.')[0].replace(/[^a-z0-9]/gi, '').toUpperCase();
    const s = { ...base, code: `${label}-${String(1000 + ((i * 7919 + domain.length * 131) % 9000))}` };
    const slug = domain.replace(/[^a-z0-9]+/g, '-');
    return {
      affiliateId: `aff_mock_${slug}`,
      email: `invites+${slug}@example.com`,
      name: SOURCE_DEFS.find((d) => d.domain === domain)?.owner || { 'wpbeginner.com': 'Awesome Motive', 'selfh.st': 'Ethan Sholly' }[domain] || domain,
      domain,
      status: 'active',
      referralCode: s.code,
      referralLink: demo ? '' : `https://plausible.io/?ref=${s.code}`,
      clicks: s.clicks,
      conversions: s.conversions,
      earningsCents: s.cents,
      currency: 'EUR',
      commissions: Array.from({ length: s.conversions }, (_, k) => ({
        id: `com_mock_${i + 1}_${k + 1}`,
        amountCents: s.cents / s.conversions,
        currency: 'EUR',
        status: k < s.conversions - 2 ? 'paid' : 'pending',
        sale: `txn_mock_${i + 1}${k + 1}`,
        tier: 1,
        createdAt: `2026-12-0${1 + (k % 3)}T10:${10 + k}:00Z`,
      })),
      testData: true,
      source: demo ? 'demo' : 'creem',
    };
  });
}

export function makeFocus(round, sales, mode = 'demo') {
  const note = mode === 'creem' ? '' : ' (test data, not a real sale)';
  const sold = sales.filter((s) => s.conversions > 0);
  const idle = sales.filter((s) => s.conversions === 0);
  const kinds = {};
  for (const s of sold) {
    const k = SOURCE_DEFS.find((d) => d.domain === s.domain)?.kind;
    if (k) kinds[k] = 1.5;
  }
  const who = (s) => (s.name && s.name !== s.domain ? `${s.name} (${s.domain})` : s.domain);
  const reasons = [];
  if (sold[0]) reasons.push(`${who(sold[0])} drove ${sold[0].conversions} test sales from "need" questions about cookie-free tracking, so round ${round} asks more of those${note}.`);
  if (sold[1]) reasons.push(`${who(sold[1])} converted ${sold[1].conversions} sales on GDPR questions; the GDPR topic gets more weight${note}.`);
  if (idle.length) reasons.push(`${idle.map((s) => s.domain).join(', ')} got no clicks yet, so they get no extra weight in the next round.`);
  return {
    round,
    topics: { 'GDPR compliance': 1.6, 'campaign tracking': 1.4, 'replace Google Analytics': 1.3, pricing: 0.8 },
    intents: { need: 1.5, alternative: 1.3, budget: 0.8 },
    sourceKinds: { ...kinds },
    reasons,
    basedOn: sales.map((s) => ({ domain: s.domain, conversions: s.conversions, earningsCents: s.earningsCents })),
    testData: true,
  };
}

// ---------- long variant (?mock=long): 24 dates, ~200 independent sources, 22 queries ----------

export const LONG_DATES = Array.from({ length: 24 }, (_, i) => `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-03`);

// 22 questions, 3 of them name the product (two comparisons and one brand question).
const LONG_QUERIES = [...QUERY_DEFS.filter((_, i) => ![13, 21, 22].includes(i)), Q('privacy friendly analytics for an agency with many client sites', 'use-case', 'agencies', 'agency')].map((q, i) => ({
  ...q,
  id: `q${String(i + 1).padStart(2, '0')}`,
}));

const WORDS_A = ['pixel', 'stack', 'growth', 'indie', 'saas', 'dev', 'data', 'web', 'privacy', 'metric', 'launch', 'bootstrap', 'cloud', 'open', 'founder', 'audience', 'tracker', 'insight', 'micro', 'solo'];
const WORDS_B = ['weekly', 'digest', 'review', 'guide', 'lab', 'notes', 'hub', 'journal', 'radar', 'tools', 'daily', 'compass', 'workshop', 'bench', 'files', 'report', 'collective', 'desk', 'watch', 'letter'];
const TLDS = ['com', 'io', 'net', 'org', 'dev', 'co', 'blog'];
const KINDS = ['blog', 'blog', 'blog', 'newsletter', 'newsletter', 'review-site', 'directory', 'forum', 'comparison-site', 'video', 'news'];
const INTENTS = ['need', 'use-case', 'category', 'comparison', 'alternative', 'budget', 'brand'];
const OWNERS = ['Anna Virtanen', 'Marcus Ellison', 'Priya Nair', 'Tomás Herrera', 'Linh Tran', 'Oskar Lund', 'Fatima Zahra', 'Daniel Brooks', 'Ines Moreau', 'Kenji Watanabe'];
const TITLES = ['Privacy-friendly analytics tools compared', 'What I use instead of Google Analytics', 'Cookieless tracking for small sites', 'Web analytics for indie hackers', 'Best lightweight analytics in 2026', 'GDPR-friendly analytics without a banner', 'Analytics stack for a bootstrapped SaaS', 'Self-hosted analytics worth running', 'Analytics tools under 20 euro a month', 'Alternatives to Google Analytics 4'];
const LONG_NAMES = [
  'the-independent-privacy-and-analytics-review.com',
  'bootstrapped-saas-founders-weekly-digest.beehiiv.com',
  'open-source-web-analytics-comparison-hub.org',
  'small-business-website-tools-and-reviews.net',
  'marketing-analytics-for-solo-founders.substack.com',
];
const slugOf = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** Source definitions for ?mock=long: the hand-written ones (offers limited) plus generated independents. */
function buildLongDefs() {
  const rand = rng(2024);
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const base = SOURCE_DEFS.map((d) => (d.cls !== 'independent' ? d : { ...d, offer: d.fit >= 0.5 && d.domain !== 'privacyguides.org' }));
  const out = [];
  const used = new Set(base.map((d) => d.domain));
  for (let i = 0; i < 195; i++) {
    let domain = i < LONG_NAMES.length ? LONG_NAMES[i] : `${pick(WORDS_A)}${pick(WORDS_B)}.${pick(TLDS)}`;
    if (used.has(domain)) domain = `${pick(WORDS_A)}-${pick(WORDS_B)}-${i}.${pick(TLDS)}`;
    used.add(domain);
    const hot = i % 19 === 5; // high-scoring sources that are poor partners: no offer
    const offered = i === 40 || i === 90 || i === 140;
    const owner = rand() < 0.65 ? pick(OWNERS) : undefined;
    const aff = Object.fromEntries([pick(INTENTS), pick(INTENTS), pick(INTENTS)].map((k) => [k, round1(0.8 + rand() * 1.4)]));
    const pages = Array.from({ length: 1 + Math.floor(rand() * 3) }, (_, k) => {
      const t = pick(TITLES);
      return [`/${slugOf(t)}${k ? '-' + (k + 1) : ''}`, t];
    });
    out.push({
      domain, cls: 'independent', kind: pick(KINDS),
      rel: round2(0.4 + rand() * 0.5),
      fit: offered ? round2(0.55 + rand() * 0.2) : round2(0.05 + rand() * 0.22),
      pos: round2(hot ? 0.75 + rand() * 0.2 : 0.15 + rand() * 0.6),
      base: round2(hot ? 0.3 + rand() * 0.1 : 0.04 + rand() ** 2 * 0.2),
      aff,
      trend: pick(['steady', 'steady', 'rising', 'fading', 'new', 'oneoff']),
      mentions: rand() < 0.4,
      comps: rand() < 0.5 ? [pick(['Matomo', 'Fathom', 'Google Analytics'])] : [],
      owner,
      ...(owner && rand() < 0.5 ? { email: `hello@${domain.split('.')[0].slice(0, 24)}.example` } : {}),
      rec: rand() < 0.8, affl: offered || rand() < 0.3, disc: offered || rand() < 0.2,
      offer: offered,
      pages,
      note: hot ? 'Large, well-read site. The publisher sets partner terms, so a small vendor has little to offer it.' : owner ? 'Small site with a named author. Little evidence of affiliate partnerships.' : 'No named owner and no contact page found.',
    });
  }
  return [...base, ...out];
}

export const LONG_OPTIONS = { queryCount: 22, months: 24, maxResults: 10 };

let longDefs;
export const longDefsOnce = () => (longDefs ||= buildLongDefs());

export function buildLongSimulation(cfg = {}) {
  return buildSimulation({ seed: 21, ...cfg, defs: longDefsOnce(), dates: LONG_DATES, queries: LONG_QUERIES, allDecisions: true });
}
