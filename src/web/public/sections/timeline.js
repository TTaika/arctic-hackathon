// Section: 4 · Over time. Shows: heatmap of who showed up per simulated date.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead, empty, badge, month } from '../ui.js';

const ROWS = 15;

function heatRow(src, dates) {
  const tl = src.metrics.timeline || [];
  const max = Math.max(1, ...tl);
  return h(
    'tr',
    {},
    h('td', { class: 'timeline-name mono', title: src.domain }, src.domain),
    ...dates.map((d, i) => {
      const c = tl[i] || 0;
      const a = c ? 0.18 + 0.82 * (c / max) : 0;
      return h('td', { class: `timeline-cell${c ? '' : ' is-zero'}`, title: `${src.domain}, ${d}: ${c} appearance${c === 1 ? '' : 's'}`, style: c ? `background:rgb(var(--heat-rgb) / ${a.toFixed(2)});color:${a > 0.55 ? 'var(--on-accent)' : 'var(--ink)'}` : null }, c ? String(c) : '');
    }),
    h('td', { class: 'timeline-trend' }, badge(src.metrics.trend, src.metrics.trend)),
  );
}

const compactHead = (d, i) => {
  const dt = new Date(d + 'T00:00:00Z');
  const m = dt.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
  const showYear = i === 0 || dt.getUTCMonth() === 0;
  return h('th', { class: 'timeline-date', title: month(d) }, m.slice(0, 3), h('span', { class: 'timeline-year' }, showYear ? String(dt.getUTCFullYear()) : ''));
};

function table(title, rows, dates, note) {
  const compact = dates.length > 12;
  return h(
    'div',
    { class: 'timeline-block' },
    h('h3', {}, title),
    note ? h('p', { class: 'muted small' }, note) : null,
    h(
      'div',
      { class: 'timeline-scroll' },
      h(
        'table',
        { class: `timeline-table${compact ? ' is-compact' : ''}` },
        h('thead', {}, h('tr', {}, h('th', {}, 'Source'), ...dates.map((d, i) => (compact ? compactHead(d, i) : h('th', { class: 'timeline-date', title: d }, month(d)))), h('th', {}, 'Trend'))),
        h('tbody', {}, rows.map((s) => heatRow(s, dates))),
      ),
    ),
  );
}

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  const sim = a?.simulation;
  if (!a || a.status !== 'done' || !sim) return;
  const ui = (ctx.ui.timeline ||= { showOut: false });
  const dates = sim.dates || [];
  const sources = a.ranking?.sources || [];
  const bySeen = (s) => s.metrics.appearances;
  const indep = sources.filter((s) => s.class === 'independent').sort((x, y) => bySeen(y) - bySeen(x)).slice(0, ROWS);
  const out = sources.filter((s) => s.class === 'out-of-reach').sort((x, y) => bySeen(y) - bySeen(x)).slice(0, ROWS);

  const methods = Object.entries(sim.stats.byMethod || {}).filter(([, n]) => n);
  root.append(
    sectionHead(
      '4 · Over time',
      'Who showed up over time',
      'Each cell counts the searches in which the source appeared on that simulated date.',
      ...methods.map(([m, n]) => badge(`${n} × ${m}`, m)),
    ),
  );
  if (methods.some(([m]) => m === 'published-before')) {
    root.append(h('p', { class: 'note' }, 'Some dates use the published-before stand-in, not Time Machine. Treat older columns as an approximation.'));
  }

  if (!dates.length || !indep.length) {
    root.append(empty('Nothing to show over time', !dates.length ? 'The simulation has no dates.' : 'No independent sources appeared in the simulated searches.'));
  } else {
    root.append(table(`Top ${indep.length} independent sources`, indep, dates));
  }
  if (out.length) {
    root.append(
      h(
        'button',
        { class: 'link timeline-toggle', onclick: () => ((ui.showOut = !ui.showOut), ctx.rerender()) },
        ui.showOut ? 'Hide out-of-reach sources' : `Show out-of-reach sources (${out.length})`,
      ),
    );
    if (ui.showOut) root.append(table('Out-of-reach sources', out, dates, 'Competitors and others that could never be partners. A benchmark.'));
  }

  const notes = (a.ranking?.notes || []).filter(Boolean);
  if (notes.length) {
    root.append(h('div', { class: 'timeline-notes' }, h('h4', {}, 'How to read this ranking'), h('ul', {}, notes.map((n) => h('li', {}, n)))));
  }

  const qs = sim.queries || [];
  const det = h('details', { class: 'timeline-queries' }, h('summary', {}, `The ${qs.length} searches simulated`));
  if (ui.queriesOpen) det.open = true;
  det.addEventListener('toggle', () => (ui.queriesOpen = det.open));
  det.append(
    qs.length
      ? h(
          'table',
          {},
          h('thead', {}, h('tr', {}, h('th', {}, 'Search'), h('th', {}, 'Intent'), h('th', {}, 'Topic'))),
          h('tbody', {}, qs.map((q) => h('tr', {}, h('td', {}, q.text), h('td', {}, badge(q.intent)), h('td', { class: 'muted' }, q.topic)))),
        )
      : h('p', { class: 'muted small' }, 'No queries.'),
  );
  root.append(det);
}
