// Section: 3 · Visibility. Shows: ranking.visibility.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, esc, sectionHead, empty, pct, num, month } from '../ui.js';

const CLASS_LABEL = { owned: 'Owned by you', independent: 'Independent', 'out-of-reach': 'Out of reach' };

function axisLabel(d, i, all) {
  const mon = new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
  const yr = d.slice(0, 4);
  return i === 0 || mon === 'Jan' || all[i - 1].asOf.slice(0, 4) !== yr ? `${mon} ${yr}` : mon;
}

function stat(label, value, note) {
  return h('div', { class: 'stat' }, h('div', { class: 'stat-label' }, label), h('div', { class: 'stat-value' }, value), note ? h('div', { class: 'stat-note' }, note) : null);
}

/** Column chart of owned share per simulated date, inline SVG. */
function dateChart(byDate) {
  const W = 560, H = 140, padL = 34, padB = 22, padT = 8;
  const n = byDate.length;
  const slot = (W - padL) / n;
  const bw = Math.max(2, Math.min(36, slot * 0.7));
  const y = (v) => padT + (H - padT - padB) * (1 - Math.min(1, Math.max(0, v)));
  const parts = [];
  for (const t of [0, 0.5, 1]) {
    parts.push(`<line x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}" style="stroke:var(--line)"/><text x="${padL - 6}" y="${y(t) + 4}" text-anchor="end" font-size="11" style="fill:var(--muted)">${Math.round(t * 100)}%</text>`);
  }
  byDate.forEach((d, i) => {
    const x = padL + slot * i + (slot - bw) / 2;
    const top = y(d.ownedShare);
    parts.push(
      `<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - padB - top).toFixed(1)}" rx="2" fill="var(--owned)"><title>${esc(d.asOf)}: ${pct(d.ownedShare)}</title></rect>`,
    );
    if (n <= 14 || i % Math.ceil(n / 12) === 0 || i === n - 1) {
      parts.push(`<text x="${(x + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10" style="fill:var(--muted)">${esc(axisLabel(d.asOf, i, byDate))}</text>`);
    }
  });
  return h('div', { class: 'visibility-chart', html: `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Share of searches with one of your pages, by date">${parts.join('')}</svg>` });
}

function classBar(byClass) {
  const keys = ['owned', 'independent', 'out-of-reach'];
  const total = keys.reduce((s, k) => s + (byClass[k] || 0), 0);
  if (total <= 0) return h('p', { class: 'muted small' }, 'No class breakdown available.');
  return h(
    'div',
    {},
    h(
      'div',
      { class: 'visibility-stack' },
      keys.map((k) => ((byClass[k] || 0) > 0 ? h('span', { style: `width:${((byClass[k] / total) * 100).toFixed(1)}%;background:var(--${k})`, title: `${CLASS_LABEL[k]}: ${pct(byClass[k])}` }) : null)),
    ),
    h(
      'div',
      { class: 'visibility-legend small' },
      keys.map((k) => h('span', {}, h('i', { style: `background:var(--${k})` }), `${CLASS_LABEL[k]} ${pct(byClass[k] || 0)}`)),
    ),
  );
}

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  const v = a?.ranking?.visibility;
  if (!a || !v) return;

  root.append(sectionHead('3 · Visibility', 'How visible are you to buying agents?', null));

  const empties = !v.byDate?.length && !v.byIntent?.length;
  root.append(
    h(
      'div',
      { class: 'grid grid-4 visibility-tiles' },
      stat('Searches with one of your pages', pct(v.ownedShare), 'across all simulated searches'),
      stat('Average rank when present', v.avgOwnedRank == null ? 'never' : `#${num(v.avgOwnedRank, 1)}`, v.avgOwnedRank == null ? 'none of your pages appeared' : 'best owned hit per search'),
    ),
    v.summary ? h('p', { class: 'visibility-summary' }, v.summary) : null,
  );
  if (empties) {
    root.append(empty('Too little data for charts', 'The simulation returned no dated or per-intent results.'));
  }

  const intents = v.byIntent || [];
  root.append(
    h(
      'div',
      { class: 'grid grid-2 visibility-grid' },
      h(
        'div',
        { class: 'card' },
        h('h3', {}, 'By kind of search'),
        intents.length
          ? h(
              'div',
              { class: 'visibility-intents' },
              intents.map((i) =>
                h(
                  'div',
                  { class: 'visibility-intent' },
                  h('span', { class: 'visibility-intent-name' }, i.intent),
                  h('div', { class: 'bar' }, h('span', { style: `width:${(i.ownedShare * 100).toFixed(1)}%` })),
                  h('span', { class: 'num small' }, pct(i.ownedShare)),
                  h('span', { class: 'muted small' }, `${i.searches} searches`),
                ),
              ),
            )
          : h('p', { class: 'muted small' }, 'No data.'),
      ),
      h('div', { class: 'card' }, h('h3', {}, 'Over time'), h('p', { class: 'muted small' }, 'Share of searches with one of your pages, per simulated date'), v.byDate?.length ? dateChart(v.byDate) : h('p', { class: 'muted small' }, 'No data.')),
      h('div', { class: 'card' }, h('h3', {}, 'Who agents read'), h('p', { class: 'muted small' }, 'Share of searches in which each class of source appeared'), classBar(v.byClass || {})),
      h(
        'div',
        { class: 'card' },
        h('h3', {}, 'Top competitors'),
        v.topCompetitors?.length
          ? h(
              'div',
              { class: 'visibility-intents' },
              v.topCompetitors.map((c) =>
                h(
                  'div',
                  { class: 'visibility-intent' },
                  h('span', { class: 'visibility-intent-name mono' }, c.domain),
                  h('div', { class: 'bar' }, h('span', { style: `width:${(c.share * 100).toFixed(1)}%;background:var(--out-of-reach)` })),
                  h('span', { class: 'num small' }, pct(c.share)),
                ),
              ),
            )
          : h('p', { class: 'muted small' }, 'No competitors appeared.'),
      ),
    ),
  );
}
