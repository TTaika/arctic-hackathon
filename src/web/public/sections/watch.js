// Section: 9 · Keep watching. Keenable monitor for the product's category (contract v2, POST /api/analyses/:id/watch).
// Contract: see the header of ../app.js. Shapes: Watch, WatchPage in shared/types.ts.
import { h, sectionHead, empty, errorBox, badge } from '../ui.js';

function relative(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

const absolute = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
};

function pageRow(p) {
  return h(
    'li',
    { class: 'watch-page' },
    h(
      'div',
      {},
      h('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer' }, p.title || p.url),
      h('div', { class: 'small muted' }, p.domain, ' · ', p.foundAt ? `${absolute(p.foundAt)} (${relative(p.foundAt)})` : 'time unknown'),
    ),
    p.knownAs ? badge(p.knownAs, p.knownAs) : badge('new source', 'new'),
  );
}

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  if (!a || !a.ranking) return;
  const ui = (ctx.ui.watch ??= { busy: false, error: null });
  const w = a.watch;

  async function run() {
    ui.busy = true;
    ui.error = null;
    ctx.rerender();
    try {
      const watch = await ctx.api.watch(a.id);
      ui.busy = false;
      ctx.patchAnalysis({ watch });
    } catch (e) {
      ui.busy = false;
      ui.error = e.message;
      ctx.rerender();
    }
  }

  const label = ui.busy ? (w ? 'Refreshing…' : 'Starting…') : w ? 'Refresh' : 'Watch this category';
  root.append(
    sectionHead(
      '9 · Keep watching',
      'Keep watching',
      'New pages in your category are the next affiliates to rank. A Keenable monitor reports them between simulation rounds.',
      h('button', { disabled: ui.busy, onclick: run }, label),
    ),
  );
  if (ui.error) root.append(errorBox('Watching failed', ui.error));
  if (!w) return;

  root.append(
    h(
      'div',
      { class: 'watch-meta' },
      h('div', {}, h('strong', {}, 'Topic: '), w.topic),
      h('div', { class: 'small muted' }, `Checked ${relative(w.checkedAt)} · ${absolute(w.checkedAt)} · monitor `, h('code', { class: 'watch-id' }, w.monitorId)),
    ),
  );
  if (!w.pages?.length) {
    root.append(empty(`Watching since ${absolute(w.checkedAt)}.`, 'Keenable reports pages published from now on.'));
    return;
  }
  const pages = [...w.pages].sort((x, y) => (Date.parse(y.foundAt) || 0) - (Date.parse(x.foundAt) || 0));
  root.append(h('ul', { class: 'watch-list' }, ...pages.map(pageRow)));
}
