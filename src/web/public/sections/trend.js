// Section (details): Found, considered and bought over time (contract v12), from opportunity.timeline.
// Shown right after the Purchases section; hidden when there is no timeline.
import { h, sectionHead, month } from '../ui.js';

const p = (v) => `${Math.round((v || 0) * 100)} %`;

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  root.replaceChildren();
  const t = ctx.analysis?.opportunity?.timeline;
  if (!t?.length) return;
  root.append(
    sectionHead('0 · Bought over time', 'Found, considered and bought over time', 'The buying agent read the results of each search as they stood on that date.'),
    h(
      'table',
      { class: 'trend-table' },
      h('thead', {}, h('tr', {}, ...['Date', 'Purchases', 'Found', 'Considered', 'Bought'].map((x, i) => h('th', { class: i ? 'num' : '' }, x)))),
      h(
        'tbody',
        {},
        t.map((r) =>
          h(
            'tr',
            {},
            h('td', {}, month(r.asOf)),
            h('td', { class: 'num' }, String(r.purchases)),
            ...[r.foundShare, r.consideredShare, r.boughtShare].map((v, i) =>
              h('td', { class: 'num' }, h('span', { class: 'trend-cell' }, h('span', { class: 'trend-track' }, h('span', { class: `trend-bar trend-bar-${i}`, style: `width:${Math.round((v || 0) * 100)}%` })), p(v))),
            ),
          ),
        ),
      ),
    ),
  );
}
