// Section: At a glance (contract v8). The headline numbers from analysis.opportunity.
// Hidden when the server does not send `opportunity` (old servers, unfinished analyses).
import { h, badge } from '../ui.js';

/** Whole-number percent. */
const p = (v) => `${Math.round((v || 0) * 100)} %`;
const n = (v) => Number(v || 0).toLocaleString('en-GB');

function whatAgentsRead(r) {
  const parts = [
    ['owned', r.ownedShare, r.owned, 'your own site'],
    ['independent', r.independentShare, r.independent, 'sources you could partner with'],
    ['out-of-reach', r.outOfReachShare, r.outOfReach, 'competitors and others out of reach'],
  ];
  return h(
    'div',
    { class: 'card glance-card' },
    h('h3', {}, 'What agents read'),
    h('p', { class: 'muted small' }, `Of ${n(r.total)} search results:`),
    h(
      'div',
      { class: 'glance-stack' },
      parts.map(([k, share, , label]) =>
        share > 0 ? h('span', { style: `width:${(share * 100).toFixed(1)}%;background:var(--${k})`, title: `${label}: ${p(share)}` }) : null,
      ),
    ),
    h(
      'div',
      { class: 'glance-figures' },
      parts.map(([k, share, count, label]) =>
        h(
          'div',
          { class: 'glance-figure' },
          h('div', { class: 'glance-figure-value' }, h('i', { style: `background:var(--${k})` }), p(share)),
          h('div', { class: 'small muted' }, label, ` (${n(count)})`),
        ),
      ),
    ),
  );
}

function howManyFind(f) {
  const gain = Math.round((f.withAffiliatesShare - f.nowShare) * 100);
  const multiple = f.nowShare > 0 ? (f.withAffiliatesShare / f.nowShare).toFixed(1) : null;
  return h(
    'div',
    { class: 'card glance-card' },
    h('h3', {}, 'How many more agents could find you'),
    h(
      'div',
      { class: 'glance-compare' },
      h('div', {}, h('div', { class: 'stat-label' }, 'Today'), h('div', { class: 'stat-value' }, p(f.nowShare)), h('div', { class: 'stat-note' }, `${n(f.now)} of ${n(f.searches)} searches with one of your pages`)),
      h('div', { class: 'glance-arrow', 'aria-hidden': 'true' }, '→'),
      h(
        'div',
        {},
        h('div', { class: 'stat-label' }, `With the ${n(f.affiliates)} proposed affiliates: up to`),
        h('div', { class: 'stat-value glance-up' }, p(f.withAffiliatesShare)),
        h('div', { class: 'stat-note' }, `${n(f.withAffiliates)} of ${n(f.searches)} searches`),
      ),
    ),
    h('p', { class: 'glance-gain' }, `+${gain} percentage points`, multiple ? ` · ${multiple}× today's reach` : ''),
    h('p', { class: 'small muted' }, `Ceiling with every independent source: ${p(f.withAllIndependentShare)} (${n(f.withAllIndependent)} searches)`),
    h('p', { class: 'small muted glance-caption' }, 'Upper bound, counted from the searches: it assumes each proposed affiliate covers you on the pages agents already read. Not a sales forecast.'),
  );
}

function howManyBuy(b) {
  return h(
    'div',
    { class: 'card glance-card' },
    h('h3', {}, 'How many more could buy'),
    h('p', {}, h('strong', {}, `Chosen today: ${p(b.nowShare)}`), ` (${n(b.now)} of ${n(b.total)} simulated purchases).`),
    h('p', {}, `In ${p(b.notConsideredShare)} (${n(b.notConsidered)} of ${n(b.total)}) the agent never considered you: it did not find you.`),
    b.reachable > 0 ? h('p', {}, `In ${n(b.reachable)} of those it read a page of a proposed affiliate.`) : null,
    h('p', { class: 'small muted' }, 'Simulated buying agents on searches that do not name your product, not real buyers.'),
  );
}

function bestAffiliates(o, ctx) {
  const top = o.best || [];
  // The first reason sentence of each source, from the ranking.
  const reasonOf = new Map((ctx.analysis?.ranking?.sources || []).map((s) => [s.domain, (s.reasons || [])[0]]));
  // Bars scale by the searches a source appears in; the part without any own page is drawn stronger.
  const max = Math.max(1, ...top.map((b) => b.searches || 0));
  const barOf = (b) => {
    const all = b.searches || 0;
    const added = all ? ((b.addedSearches || 0) / all) * 100 : 0;
    return h(
      'div',
      { class: 'bar', title: `${n(all)} searches, ${n(b.addedSearches)} of them without you` },
      h('span', { class: 'glance-bar-all', style: `width:${((all / max) * 100).toFixed(1)}%` }, h('i', { style: `width:${added.toFixed(1)}%` })),
    );
  };
  return h(
    'div',
    { class: 'card glance-card' },
    h('h3', {}, 'Best affiliates'),
    top.length
      ? h(
          'div',
          { class: 'glance-best' },
          top.map((b) =>
            h(
              'div',
              { class: 'glance-best-row' },
              h('div', { class: 'glance-best-name' }, h('strong', { title: b.domain }, b.domain)),
              h('div', { class: 'glance-best-offer' }, badge(b.tier, b.tier), ` ${b.commissionPct} %`),
              barOf(b),
              h('div', { class: 'small muted' }, `in ${n(b.searches)} searches · ${n(b.addedSearches)} of them without you`),
              reasonOf.get(b.domain) ? h('p', { class: 'glance-best-reason' }, reasonOf.get(b.domain)) : null,
            ),
          ),
        )
      : h('p', { class: 'muted' }, 'No source has an offer yet.'),
    top.length ? h('p', { class: 'small muted' }, 'Ranked by score: steadiness, position and fit count, not only reach.') : null,
    o.found.affiliates
      ? h('button', { class: 'link', onclick: () => ctx.scrollTo('sources') }, `All ${n(o.found.affiliates)} with evidence →`)
      : null,
  );
}

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  root.replaceChildren();
  const o = ctx.analysis?.opportunity;
  if (!o?.results || !o?.found) return;
  // No section title: the three parts carry their own.
  root.append(
    h(
      'div',
      { class: 'glance' },
      whatAgentsRead(o.results),
      h('div', { class: 'grid grid-2' }, howManyFind(o.found), o.bought ? howManyBuy(o.bought) : null),
      bestAffiliates(o, ctx),
    ),
  );
}
