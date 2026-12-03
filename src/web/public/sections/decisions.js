// Section: What the agent bought (contract v4). From ranking.visibility.purchases and simulation.decisions.
// Contract: see the header of ../app.js. Shapes: AgentDecision, Visibility.purchases in shared/types.ts.
import { h, sectionHead, badge, pct } from '../ui.js';

const PAGE = 8;
const FILTERS = [
  ['all', 'All', () => true],
  ['chosen', 'Chose you', (d) => d.customerChosen],
  ['considered', 'Considered you', (d) => d.customerConsidered],
  ['none', 'Not considered', (d) => !d.customerConsidered],
];

function stat(label, value, note) {
  return h('div', { class: 'stat' }, h('div', { class: 'stat-label' }, label), h('div', { class: 'stat-value' }, value), note ? h('div', { class: 'stat-note' }, note) : null);
}

function decisionItem(d, queries) {
  const q = queries.get(d.queryId);
  return h(
    'div',
    { class: `decisions-item ${d.customerChosen ? 'won' : ''}` },
    h('div', { class: 'decisions-query' }, q?.text || d.queryId),
    h(
      'div',
      { class: 'decisions-meta' },
      d.chosenProduct ? badge(`Chose: ${d.chosenProduct}`, d.customerChosen ? 'owned' : '') : badge('no decision', 'warn'),
      d.customerChosen ? badge('your product', 'owned') : d.customerConsidered ? badge('considered you') : badge('did not consider you', 'out-of-reach'),
      d.considered?.length ? h('span', { class: 'muted small' }, `Weighed: ${d.considered.join(', ')}`) : null,
    ),
    d.reasoning ? h('blockquote', { class: 'decisions-quote' }, d.reasoning) : null,
    d.citations?.length
      ? h(
          'ul',
          { class: 'decisions-cites' },
          d.citations.map((c) => h('li', {}, h('a', { href: c.url, target: '_blank', rel: 'noopener' }, c.domain), h('span', { class: 'muted' }, ` · ${c.why}`))),
        )
      : null,
  );
}

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  const p = a?.ranking?.visibility?.purchases;
  const decisions = a?.simulation?.decisions;
  if (!a || (!p && !decisions?.length)) return;

  const ui = (ctx.ui.decisions ||= { filter: 'all', shown: PAGE });
  const queries = new Map((a.simulation?.queries || []).map((q) => [q.id, q]));
  root.append(sectionHead('What the agent bought', 'Do the sources we rank drive purchases?', 'Simulated buying agents, not real buyers. Each read the latest search results and picked a product.'));

  if (p) {
    const share = (n) => (p.total ? ` (${pct(n / p.total)})` : '');
    root.append(
      h(
        'div',
        { class: 'grid grid-4 decisions-tiles' },
        stat('Chosen in', `${p.customerChosen} of ${p.total}`, `purchases${share(p.customerChosen)}`),
        stat('Considered in', `${p.customerConsidered} of ${p.total}`, `purchases${share(p.customerConsidered)}`),
      ),
      p.summary ? h('p', { class: 'decisions-summary' }, p.summary) : null,
    );
    if (p.topChosen?.length) {
      const max = Math.max(1, ...p.topChosen.map((c) => c.count));
      const myName = String(a.profile?.name || '').toLowerCase();
      const myDomain = a.profile?.domain;
      const mine = (c) => (myDomain && c.domain === myDomain) || (myName && c.product.toLowerCase() === myName);
      root.append(
        h('h3', {}, 'Most chosen products'),
        h(
          'div',
          { class: 'decisions-bars' },
          p.topChosen.map((c) =>
            h(
              'div',
              { class: `decisions-bar ${mine(c) ? 'mine' : ''}` },
              h('span', { class: 'decisions-bar-name', title: c.domain || c.product }, mine(c) ? `${c.product} (you)` : c.product),
              h('div', { class: 'bar' }, h('span', { style: `width:${((c.count / max) * 100).toFixed(1)}%` })),
              h('span', { class: 'num small' }, c.count),
            ),
          ),
        ),
      );
    }
  }

  if (!decisions?.length) return;
  const isNamed = (d) => !!queries.get(d.queryId)?.namesProduct;
  const named = decisions.filter(isNamed);
  const base = ui.includeNamed ? decisions : decisions.filter((d) => !isNamed(d));
  const productName = a.profile?.name || 'your product';
  const noun = named.length === 1 ? 'search' : 'searches';
  const list = base.filter(FILTERS.find(([k]) => k === ui.filter)[2]);
  const shown = list.slice(0, ui.shown);
  root.append(
    h('h3', {}, `Decisions (${base.length})`),
    h(
      'div',
      { class: 'decisions-chips' },
      FILTERS.map(([k, label, fn]) =>
        h('button', { class: `decisions-chip ${ui.filter === k ? 'active' : ''}`, onclick: () => ((ui.filter = k), (ui.shown = PAGE), ctx.rerender()) }, `${label} (${base.filter(fn).length})`),
      ),
    ),
    named.length
      ? h(
          'p',
          { class: 'small muted' },
          ui.includeNamed ? `Including ${named.length} ${noun} that name ${productName}. ` : `Not counted: ${named.length} ${noun} that name ${productName}. `,
          h('button', { class: 'btn', onclick: () => ((ui.includeNamed = !ui.includeNamed), (ui.shown = PAGE), ctx.rerender()) }, ui.includeNamed ? 'Exclude them' : 'Include them'),
        )
      : null,
    list.length ? h('div', { class: 'decisions-list' }, shown.map((d) => decisionItem(d, queries))) : h('p', { class: 'muted' }, 'No decisions match this filter.'),
  );
  if (list.length > shown.length) {
    root.append(h('p', {}, h('button', { class: 'btn', onclick: () => ((ui.shown = list.length), ctx.rerender()) }, `Show all ${list.length}`)));
  }
}
