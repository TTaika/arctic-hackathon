// Pure Markdown formatter for a ranking report: simulation facts, visibility, top independent
// sources with their full score breakdown, owned advice and notes. Used by scripts/report.ts.
import type { RankedSource, RankingResult, Simulation } from '../../shared/types.ts';

const TOP_N = 10;
const EVIDENCE_LINES = 3;

const pct = (x: number): string => `${Math.round(x * 100)}%`;
const num = (x: number, digits = 1): string => (Number.isInteger(x) ? String(x) : x.toFixed(digits));

/** Make a value safe inside a Markdown table cell. */
function cell(s: string | number): string {
  return String(s).replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
}

function table(head: string[], rows: (string | number)[][]): string[] {
  return [
    `| ${head.map(cell).join(' | ')} |`,
    `| ${head.map(() => '---').join(' | ')} |`,
    ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`),
  ];
}

/**
 * Searches (keyed `queryId@asOf`) in which no owned domain appeared. Owned = the profile's
 * domain plus every source the ranking classed as owned. Failed searches are left out.
 */
function gapSearchKeys(sim: Simulation, ranking: RankingResult): Set<string> {
  const owned = new Set([sim.profile.domain, ...ranking.sources.filter((s) => s.class === 'owned').map((s) => s.domain)]);
  const gaps = new Set<string>();
  for (const run of sim.runs) {
    if (run.error) continue;
    if (!run.hits.some((h) => owned.has(h.domain))) gaps.add(`${run.queryId}@${run.asOf}`);
  }
  return gaps;
}

/** Share of the source's appearances that fall in gap searches, with the count. */
function gapCoverage(source: RankedSource, gaps: Set<string>): { share: number; count: number } {
  const keys = new Set(source.evidence.map((e) => `${e.queryId}@${e.asOf}`));
  let count = 0;
  for (const k of keys) if (gaps.has(k)) count++;
  return { share: keys.size ? count / keys.size : 0, count };
}

/** The top independent sources by score, highest first. */
export function topIndependent(ranking: RankingResult, n = TOP_N): RankedSource[] {
  return ranking.sources
    .filter((s) => s.class === 'independent')
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}

function factsSection(sim: Simulation): string[] {
  const { profile, stats } = sim;
  const methods = Object.entries(stats.byMethod)
    .map(([m, n]) => `${m} ${n}`)
    .join(', ');
  const dates = sim.dates.length ? `${sim.dates.length} (${sim.dates[0]} to ${sim.dates[sim.dates.length - 1]})` : '0';
  const intents = [...new Set(sim.queries.map((q) => q.intent))].join(', ');
  const lines = [
    '## Simulation',
    '',
    `- Product: ${profile.name} (${profile.domain}), ${profile.category}`,
    `- Queries: ${sim.queries.length} (intents: ${intents || 'none'})`,
    `- Dates: ${dates}`,
    `- Searches: ${stats.planned} planned, ${stats.done} done, ${stats.failed} failed, ${stats.empty} empty`,
    `- Method: ${methods || 'none'}`,
  ];
  if (sim.notes.length) {
    lines.push('- Notes:');
    for (const n of sim.notes) lines.push(`  - ${n}`);
  }
  return lines;
}

function visibilitySection(ranking: RankingResult): string[] {
  const v = ranking.visibility;
  const lines = [
    '## Visibility',
    '',
    v.summary,
    '',
    `- Owned share of searches: ${pct(v.ownedShare)}`,
    `- Average best owned rank: ${v.avgOwnedRank === null ? 'never appeared' : num(v.avgOwnedRank)}`,
    `- By class: owned ${pct(v.byClass.owned)}, independent ${pct(v.byClass.independent)}, out-of-reach ${pct(v.byClass['out-of-reach'])}`,
  ];
  if (v.topCompetitors.length) {
    lines.push(`- Top competitors: ${v.topCompetitors.map((c) => `${c.domain} ${pct(c.share)}`).join(', ')}`);
  }
  lines.push('', ...table(['Intent', 'Searches', 'Owned share'], v.byIntent.map((r) => [r.intent, r.searches, pct(r.ownedShare)])));
  return lines;
}

function sourceSection(s: RankedSource, i: number, queries: number, gaps: Set<string>): string[] {
  const m = s.metrics;
  const gap = gapCoverage(s, gaps);
  const lines = [
    `### ${i + 1}. ${s.domain} (score ${s.score})`,
    '',
    `- Class: ${s.class}. ${s.classReason}`,
    `- Kind: ${s.kind}`,
    `- Metrics: ${m.appearances} appearances, reach ${pct(m.reach)} (${m.queriesHit} of ${queries} queries), ` +
      `avg rank ${num(m.avgRank)} (best ${m.bestRank}), persistence ${pct(m.persistence)}, trend ${m.trend}, ` +
      `gap coverage ${pct(gap.share)} (${gap.count} searches without an owned page)`,
    '',
    ...table(
      ['Factor', 'Weight', 'Value', 'Points', 'Explanation'],
      s.breakdown.map((f) => [f.factor, num(f.weight, 2), num(f.value, 2), num(f.points), f.explanation]),
    ),
  ];
  if (s.reasons.length) {
    lines.push('', '**Reasons**', '');
    for (const r of s.reasons) lines.push(`- ${r}`);
  }
  lines.push('');
  lines.push(s.offer ? `**Offer:** ${s.offer.tier}, ${num(s.offer.commissionPct)}%. ${s.offer.reasoning}` : '**Offer:** none');
  const p = m.partnerSignals;
  lines.push('', '**Partner signals**', '');
  if (p) {
    lines.push(
      `- Owner: ${p.hasIdentifiableOwner ? (p.ownerName ?? 'identifiable, name not found') : 'not identifiable'}`,
      `- Contact: ${[p.contactEmail, p.contactUrl].filter(Boolean).join(', ') || 'none found'}`,
      `- Recommends products: ${p.recommendsProducts ? 'yes' : 'no'}; affiliate links: ${p.usesAffiliateLinks ? 'yes' : 'no'}; discloses affiliation: ${p.disclosesAffiliation ? 'yes' : 'no'}`,
      `- Note: ${p.note}`,
    );
  } else {
    lines.push('- Not inspected.');
  }
  const ev = s.evidence.slice(0, EVIDENCE_LINES);
  if (ev.length) {
    lines.push('', `**Evidence** (${ev.length} of ${s.evidence.length})`, '');
    for (const e of ev) lines.push(`- "${e.queryText}" on ${e.asOf}: rank ${e.rank}, ${e.url}`);
  }
  return lines;
}

/** The full report. Pure: same inputs, same text. */
export function formatReport(sim: Simulation, ranking: RankingResult): string {
  const gaps = gapSearchKeys(sim, ranking);
  const top = topIndependent(ranking);
  const lines = [`# ${sim.profile.name}: who AI agents read`, '', ...factsSection(sim), '', ...visibilitySection(ranking), ''];

  lines.push(`## Top ${top.length} independent sources`, '');
  const weights = Object.entries(ranking.weights);
  if (weights.length) lines.push(`Weights: ${weights.map(([k, w]) => `${k} ${num(w, 2)}`).join(', ')}`, '');
  if (!top.length) lines.push('No independent sources found.', '');
  top.forEach((s, i) => lines.push(...sourceSection(s, i, sim.queries.length, gaps), ''));

  lines.push('## Owned advice', '');
  if (!ranking.ownedAdvice.length) lines.push('None.', '');
  for (const a of ranking.ownedAdvice) {
    lines.push(`- **${a.url || 'Missing page'}**: ${a.issue} ${a.advice}`);
    for (const e of a.evidence) lines.push(`  - ${e}`);
  }
  if (ranking.ownedAdvice.length) lines.push('');

  lines.push('## Ranking notes', '');
  if (!ranking.notes.length) lines.push('None.');
  for (const n of ranking.notes) lines.push(`- ${n}`);
  return lines.join('\n') + '\n';
}
