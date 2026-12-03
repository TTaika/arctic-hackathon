// Section: 5 · Ranked independent sources. Shows: score, breakdown, reasons, evidence, offer.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead, empty, badge, sparkline, testBadge, dataBadge, num, pct, money } from '../ui.js';

const TABS = [
  ['independent', 'Independent', 'Could become affiliates'],
  ['out-of-reach', 'Out of reach', 'Benchmark only'],
  ['owned', 'Owned', 'Your own pages'],
];
// Factor colours are tokens in styles.css (--factor-*, --chart-1..8), so a restyle only changes :root.
const FACTOR_COLORS = {
  reach: 'var(--factor-reach)',
  position: 'var(--factor-position)',
  persistence: 'var(--factor-persistence)',
  relevance: 'var(--factor-relevance)',
  partnerFit: 'var(--factor-partner-fit)',
  sales: 'var(--factor-sales)',
};
const FACTOR_LABELS = { reach: 'Reach', position: 'Position', persistence: 'Persistence', relevance: 'Relevance', partnerFit: 'Partner fit', sales: 'Sales', influence: 'Influence on purchases' };
const EXTRA_COLORS = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `var(--chart-${i})`);
const extraColors = new Map();
const humanize = (f) => {
  const t = String(f ?? '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .trim()
    .toLowerCase();
  return t ? t[0].toUpperCase() + t.slice(1) : '–';
};
let demoMode = false; // set per render from ctx.affiliateMode
const factorLabel = (f) => (demoMode && f === 'sales' ? 'Sales (test data)' : FACTOR_LABELS[f] || humanize(f));
const factorColor = (f) => {
  if (FACTOR_COLORS[f]) return FACTOR_COLORS[f];
  if (!extraColors.has(f)) extraColors.set(f, EXTRA_COLORS[extraColors.size % EXTRA_COLORS.length]);
  return extraColors.get(f);
};
const PAGE = 25;
const kindLabel = (k) => String(k || 'other').replace(/-/g, ' ');

function trendBadge(t) {
  const arrow = { rising: '↗ ', fading: '↘ ', steady: '→ ' }[t] || '';
  return badge(arrow + t, t);
}

function scoreCell(score) {
  const w = Math.max(0, Math.min(100, score || 0));
  return h('div', { class: 'sources-score' }, h('strong', { class: 'num' }, num(score)), h('div', { class: 'bar' }, h('span', { style: `width:${w}%` })));
}

function breakdownBlock(s) {
  if (!s.breakdown?.length) return null;
  return h(
    'div',
    { class: 'sources-block' },
    h('h3', {}, 'How the score is built'),
    h(
      'div',
      { class: 'sources-stack', role: 'img', 'aria-label': 'Score breakdown' },
      s.breakdown.map((f) => h('span', { style: `width:${Math.max(0, f.points)}%;background:${factorColor(f.factor)}`, title: `${factorLabel(f.factor)}: ${num(f.points, 1)} points` })),
    ),
    h(
      'table',
      { class: 'sources-factors' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Factor'), h('th', { class: 'num' }, 'Weight'), h('th', { class: 'num' }, 'Value'), h('th', { class: 'num' }, 'Points'), h('th', {}, 'Why'))),
      h(
        'tbody',
        {},
        s.breakdown.map((f) =>
          h(
            'tr',
            {},
            h('td', { class: 'nowrap' }, h('span', { class: 'sources-dot', style: `background:${factorColor(f.factor)}` }), factorLabel(f.factor)),
            h('td', { class: 'num' }, pct(f.weight)),
            h('td', { class: 'num' }, num(f.value, 2)),
            h('td', { class: 'num' }, h('strong', {}, num(f.points, 1))),
            h('td', {}, f.explanation),
          ),
        ),
      ),
    ),
  );
}

function partnerBlock(s) {
  const p = s.metrics.partnerSignals;
  const m = s.metrics;
  const yn = (v) => (v ? 'Yes' : 'No');
  const items = [];
  if (p) {
    items.push(['Owner', p.hasIdentifiableOwner ? p.ownerName || 'Identifiable' : 'Not identified']);
    if (p.contactEmail || p.contactUrl) {
      items.push([
        'Public contact',
        h(
          'span',
          {},
          p.contactEmail ? h('span', { class: 'mono' }, p.contactEmail) : null,
          p.contactEmail && p.contactUrl ? ' · ' : null,
          p.contactUrl ? h('a', { href: p.contactUrl, target: '_blank', rel: 'noopener' }, 'contact page') : null,
          ' ',
          badge('not mailed in the demo', 'warn'),
        ),
      ]);
    } else items.push(['Public contact', 'None found']);
    items.push(['Recommends products', yn(p.recommendsProducts)]);
    items.push(['Uses affiliate links', yn(p.usesAffiliateLinks)]);
    items.push(['Discloses affiliation', yn(p.disclosesAffiliation)]);
  }
  items.push(['Mentions your product', yn(m.mentionsCustomer)]);
  items.push(['Mentions competitors', m.mentionsCompetitors?.length ? m.mentionsCompetitors.join(', ') : 'None']);
  return h(
    'div',
    { class: 'sources-block' },
    h('h3', {}, 'Partner signals'),
    p ? null : h('p', { class: 'muted small' }, 'No page fetch result for this source.'),
    h('dl', { class: 'sources-dl' }, items.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
    p?.note ? h('p', { class: 'small muted' }, p.note) : null,
  );
}

function evidenceTable(s) {
  const rows = [...(s.evidence || [])].sort((a, b) => (a.asOf < b.asOf ? -1 : a.asOf > b.asOf ? 1 : a.rank - b.rank));
  if (!rows.length) return h('p', { class: 'muted small' }, 'No recorded appearances.');
  return h(
    'div',
    { class: 'sources-evidence' },
    h(
      'table',
      {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Search'), h('th', {}, 'Date'), h('th', { class: 'num' }, 'Rank'), h('th', {}, 'Page'))),
      h(
        'tbody',
        {},
        rows.map((e) =>
          h(
            'tr',
            {},
            h('td', {}, e.queryText),
            h('td', { class: 'nowrap' }, e.asOf),
            h('td', { class: 'num' }, `#${e.rank}`),
            h('td', {}, h('a', { href: e.url, target: '_blank', rel: 'noopener' }, e.title || e.url)),
          ),
        ),
      ),
    ),
  );
}

function detail(s) {
  const m = s.metrics;
  return h(
    'div',
    { class: 'sources-detail' },
    s.classReason ? h('p', { class: 'small muted' }, h('strong', {}, 'Why this class: '), s.classReason) : null,
    s.reasons?.length ? h('div', { class: 'sources-block' }, h('h3', {}, 'Why it ranks here'), h('ul', { class: 'sources-reasons' }, s.reasons.map((r) => h('li', {}, r)))) : null,
    h(
      'div',
      { class: 'sources-cols' },
      breakdownBlock(s),
      h(
        'div',
        {},
        m.citedIn != null
          ? h('div', { class: 'sources-block' }, h('h3', {}, 'Cited by buying agents'), h('p', {}, `Cited in ${m.citedIn} simulated ${m.citedIn === 1 ? 'purchase' : 'purchases'}.`))
          : null,
        s.offer
          ? h(
              'div',
              { class: 'sources-block' },
              h('h3', {}, 'Suggested offer'),
              h('p', {}, badge(s.offer.tier, s.offer.tier), ' ', h('strong', {}, `${s.offer.commissionPct} % commission`)),
              h('p', {}, s.offer.reasoning),
              h('p', { class: 'small muted' }, 'Advice only. CREEM sets the real rate on the program.'),
            )
          : null,
        partnerBlock(s),
        m.sales
          ? h(
              'div',
              { class: 'sources-block' },
              h('h3', {}, demoMode ? 'Sales (test data) ' : 'Sales ', demoMode ? dataBadge({ source: 'demo' }) : m.sales.testData ? testBadge() : null),
              demoMode ? h('p', { class: 'small muted' }, 'Made by this app to show the loop, not a real sale.') : null,
              h('p', {}, `${m.sales.clicks} clicks · ${m.sales.conversions} sales · ${money(m.sales.earningsCents, m.sales.currency)} earned`),
            )
          : null,
      ),
    ),
    s.topPages?.length
      ? h(
          'div',
          { class: 'sources-block' },
          h('h3', {}, 'Top pages'),
          h(
            'ul',
            { class: 'sources-pages' },
            s.topPages.map((p) => h('li', {}, h('a', { href: p.url, target: '_blank', rel: 'noopener' }, p.title || p.url), h('span', { class: 'muted small' }, ` · ${p.appearances} appearances`))),
          ),
        )
      : null,
    h(
      'div',
      { class: 'sources-block' },
      h('h3', {}, `Evidence: ${s.evidence?.length || 0} appearances`, h('span', { class: 'muted small' }, ` · first seen ${m.firstSeen || '–'}, last seen ${m.lastSeen || '–'}`)),
      evidenceTable(s),
    ),
  );
}

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  demoMode = ctx.affiliateMode === 'demo';
  const a = ctx.analysis;
  root.replaceChildren();
  const ranking = a?.ranking;
  if (!a || !ranking) return;
  const ui = (ctx.ui.sources ||= { tab: 'independent', open: new Set(), shown: {} });
  const all = ranking.sources || [];
  const counts = Object.fromEntries(TABS.map(([k]) => [k, all.filter((s) => s.class === k).length]));
  const full = all
    .filter((s) => s.class === ui.tab)
    .sort((x, y) => (ui.tab === 'independent' ? y.score - x.score : y.metrics.appearances - x.metrics.appearances));
  const rankOf = new Map(full.map((s, i) => [s.domain, i + 1]));
  const offerCount = full.filter((s) => s.offer).length;
  const offerOnly = ui.tab === 'independent' && offerCount > 0 && ui.offerOnly !== false;
  const view = offerOnly ? full.filter((s) => s.offer) : full;
  const pageKey = ui.tab + (offerOnly ? ':offer' : '');
  const limit = ui.shown[pageKey] || PAGE;
  const list = view.slice(0, limit);
  const searches = a.simulation?.stats?.done ?? null;

  const tabs = h(
    'div',
    { class: 'sources-tabs', role: 'tablist' },
    TABS.map(([k, label, hint]) =>
      h('button', { class: `sources-tab ${ui.tab === k ? 'active' : ''}`, role: 'tab', title: hint, onclick: () => ((ui.tab = k), ctx.rerender()) }, `${label} (${counts[k]})`),
    ),
  );
  root.append(sectionHead('5 · Ranked sources', 'Who agents rely on', 'Ranked by how often, how high and how steadily they appear in simulated agent searches.', tabs));

  if (searches != null && searches < 20) root.append(h('div', { class: 'note' }, `Only ${searches} searches ran. Treat these ranks as a thin sample.`));
  const w = ranking.weights || {};
  if (Object.keys(w).length) {
    root.append(
      h(
        'p',
        { class: 'small muted sources-weights' },
        h('strong', {}, 'Score weights: '),
        Object.entries(w)
          .map(([k, v]) => `${factorLabel(k)} ${pct(v)}`)
          .join(' · '),
      ),
    );
  }

  if (ui.tab === 'independent' && offerCount > 0) {
    root.append(
      h(
        'div',
        { class: 'sources-tabs', role: 'group', 'aria-label': 'Offer filter' },
        h('button', { class: `sources-tab ${offerOnly ? 'active' : ''}`, onclick: () => ((ui.offerOnly = true), ctx.rerender()) }, `With an offer (${offerCount})`),
        h('button', { class: `sources-tab ${offerOnly ? '' : 'active'}`, onclick: () => ((ui.offerOnly = false), ctx.rerender()) }, `All independent (${full.length})`),
      ),
    );
  }

  const tabHint = TABS.find(([k]) => k === ui.tab)[2];
  if (!list.length) {
    root.append(
      empty(
        ui.tab === 'independent' ? 'No independent sources found' : `No ${ui.tab} sources`,
        ui.tab === 'independent' ? 'None of the simulated searches returned a source that could become an affiliate.' : tabHint,
      ),
    );
    return;
  }

  const showSelect = ui.tab === 'independent';
  const showCited = full.some((s) => s.metrics.citedIn != null);
  const cols = (showSelect ? 9 : 6) + (showCited ? 1 : 0);
  const body = [];
  list.forEach((s) => {
    const m = s.metrics;
    const open = ui.open.has(s.domain);
    const toggle = () => {
      if (open) ui.open.delete(s.domain);
      else ui.open.add(s.domain);
      ctx.rerender();
    };
    const cb = s.offer
      ? h('input', {
          type: 'checkbox',
          checked: ctx.selected.has(s.domain),
          'aria-label': `Invite ${s.domain}`,
          onclick: (e) => e.stopPropagation(),
          onchange: (e) => {
            if (e.target.checked) ctx.selected.add(s.domain);
            else ctx.selected.delete(s.domain);
            ctx.rerender();
          },
        })
      : null;
    body.push(
      h(
        'tr',
        { class: `sources-row ${open ? 'open' : ''}`, onclick: toggle, tabindex: 0, onkeydown: (e) => (e.key === 'Enter' ? toggle() : null) },
        h('td', { class: 'num sources-rank' }, `${open ? '▾' : '▸'} ${rankOf.get(s.domain)}`),
        h('td', {}, h('div', { class: 'sources-domain' }, s.domain), badge(kindLabel(s.kind), s.class)),
        ui.tab === 'independent' ? h('td', {}, scoreCell(s.score)) : null,
        h('td', {}, trendBadge(m.trend), ' ', sparkline(m.timeline || [], { width: 72, height: 22 })),
        h('td', { class: 'num' }, pct(m.reach)),
        h('td', { class: 'num' }, `#${num(m.avgRank, 1)}`),
        h('td', { class: 'num' }, pct(m.persistence)),
        showCited ? h('td', { class: 'num' }, m.citedIn == null ? '–' : `${m.citedIn} ${m.citedIn === 1 ? 'purchase' : 'purchases'}`) : null,
        showSelect ? h('td', {}, s.offer ? [badge(s.offer.tier, s.offer.tier), ' ', h('strong', {}, `${s.offer.commissionPct} %`)] : h('span', { class: 'muted' }, '–')) : null,
        showSelect ? h('td', { class: 'sources-check' }, cb) : null,
      ),
    );
    if (open) body.push(h('tr', { class: 'sources-detail-row' }, h('td', { colspan: cols }, detail(s))));
  });

  const more = view.length - list.length;
  root.append(
    h('p', { class: 'small muted' }, `${tabHint}. Click a row for the evidence.${more > 0 ? ` Showing ${list.length} of ${view.length}.` : ''}`),
    h(
      'table',
      { class: 'sources-table' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          h('th', {}, '#'),
          h('th', {}, 'Source'),
          ui.tab === 'independent' ? h('th', {}, 'Score') : null,
          h('th', {}, 'Trend'),
          h('th', { class: 'num', title: 'Share of searches it appears in' }, 'Reach'),
          h('th', { class: 'num', title: 'Mean rank when it appears' }, 'Position'),
          h('th', { class: 'num', title: 'Share of dates it appears on' }, 'Persistence'),
          showCited ? h('th', { class: 'num', title: 'Simulated purchases in which the buying agent cited this source' }, 'Cited in') : null,
          showSelect ? h('th', {}, 'Offer') : null,
          showSelect ? h('th', {}, 'Invite') : null,
        ),
      ),
      h('tbody', {}, body),
    ),
  );
  if (more > 0) {
    root.append(
      h(
        'p',
        {},
        h('button', { class: 'btn', onclick: () => ((ui.shown[pageKey] = limit + PAGE), ctx.rerender()) }, `Show ${Math.min(PAGE, more)} more`),
        h('span', { class: 'muted small' }, ` ${more} not shown`),
      ),
    );
  }
}
