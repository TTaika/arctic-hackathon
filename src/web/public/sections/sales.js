// Section: 7 · Sales feedback. Shows: sync-sales, focus, rerun.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead, empty, errorBox, badge, dataBadge, testBadge, isDemo, demoBanner, money, num, toast } from '../ui.js';

function weightChips(obj) {
  const entries = Object.entries(obj ?? {}).filter(([, v]) => v != null);
  if (!entries.length) return h('span', { class: 'muted' }, 'none');
  return h(
    'div',
    { class: 'sales-weights' },
    ...entries
      .sort((x, y) => y[1] - x[1])
      .map(([k, v]) => h('span', { class: `badge ${v > 1 ? 'badge-ok' : v < 1 ? 'badge-warn' : ''}` }, `${k} ×${num(v, 1)}`)),
  );
}

function changes(a, prev) {
  const top = (r) => r.sources.filter((s) => s.class === 'independent').slice(0, 10);
  const before = top(prev.ranking);
  const after = top(a.ranking);
  const bi = new Map(before.map((s, i) => [s.domain, { s, pos: i + 1 }]));
  const ai = new Map(after.map((s) => [s.domain, s]));
  const delta = (v) =>
    v > 0 ? h('span', { class: 'sales-up' }, `▲ ${v}`) : v < 0 ? h('span', { class: 'sales-down' }, `▼ ${-v}`) : h('span', { class: 'muted' }, '=');
  const rows = after.map((s, i) => {
    const old = bi.get(s.domain);
    return h(
      'tr',
      {},
      h('td', { class: 'num' }, String(i + 1)),
      h('td', {}, s.domain, old ? null : [' ', badge('new', 'new')]),
      h('td', { class: 'num' }, old ? `${num(old.s.score)} → ${num(s.score)}` : num(s.score)),
      h('td', {}, old ? delta(old.pos - (i + 1)) : ''),
    );
  });
  const dropped = before.filter((s) => !ai.has(s.domain));
  return h(
    'div',
    {},
    h('table', {}, h('thead', {}, h('tr', {}, ...['#', 'Source', 'Score', 'Position'].map((t) => h('th', {}, t)))), h('tbody', {}, ...rows)),
    dropped.length ? h('p', { class: 'small muted' }, 'Dropped out of the top 10: ', dropped.map((s) => s.domain).join(', ')) : null,
  );
}

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  if (!a || !a.ranking) return;
  const ui = (ctx.ui.sales ??= { syncing: false, rerunning: false, error: null });
  const demo = ctx.affiliateMode === 'demo';

  async function sync() {
    ui.syncing = true;
    ui.error = null;
    ctx.rerender();
    try {
      const r = await ctx.api.syncSales(a.id);
      ui.syncing = false;
      ctx.patchAnalysis({ invites: r.invites, sales: r.sales, focus: r.focus, ranking: r.ranking });
    } catch (e) {
      ui.syncing = false;
      ui.error = e.message;
      ctx.rerender();
    }
  }
  async function rerun() {
    ui.rerunning = true;
    ui.error = null;
    ctx.rerender();
    try {
      const r = await ctx.api.rerun(a.id);
      ui.rerunning = false;
      toast('Next round started.', 'ok');
      await ctx.open(r.id);
    } catch (e) {
      ui.rerunning = false;
      ui.error = e.message;
      ctx.rerender();
    }
  }

  root.append(
    sectionHead(
      '7 · Sales feedback',
      'Sales feedback',
      demo ? 'Test sales made by this app, and where the next round should look.' : 'What your invited partners sold in CREEM, and where the next round should look.',
      h('button', { disabled: ui.syncing, onclick: sync }, ui.syncing ? (demo ? 'Loading…' : 'Syncing…') : demo ? 'Load test sales' : 'Sync sales from CREEM'),
    ),
  );
  if (ui.error) root.append(errorBox('Sales step failed', ui.error));

  const sales = a.sales ?? [];
  if (!sales.length) {
    root.append(
      empty(
        'No affiliate sales yet',
        a.invites?.length ? 'Invitations are out. Sync again once partners have accepted and sold.' : 'Send invitations first, then sync sales.',
      ),
    );
  } else {
    const showLink = sales.some((s) => s.referralLink);
    root.append(
      ...(demo || sales.some(isDemo) ? [demoBanner()] : []),
      h(
        'table',
        {},
        h('thead', {}, h('tr', {}, ...['Partner', 'Status', 'Clicks', 'Conversions', 'Earnings', ...(showLink ? ['Referral link'] : [])].map((t) => h('th', {}, t)))),
        h(
          'tbody',
          {},
          ...sales.map((s) =>
            h(
              'tr',
              {},
              h('td', {}, h('strong', {}, s.domain || s.name), s.testData || isDemo(s) ? [' ', dataBadge(s)] : null),
              h('td', {}, badge(s.status, s.status)),
              h('td', { class: 'num' }, num(s.clicks)),
              h('td', { class: 'num' }, num(s.conversions)),
              h('td', { class: 'num' }, money(s.earningsCents, s.currency), s.testData || isDemo(s) ? [' ', isDemo(s) ? dataBadge(s) : testBadge('test')] : null),
              showLink
                ? h('td', {}, s.referralLink ? h('a', { href: s.referralLink, target: '_blank', rel: 'noopener', class: 'mono small' }, s.referralCode || 'link') : '')
                : null,
            ),
          ),
        ),
      ),
    );
  }

  const f = a.focus;
  const focusDemo = demo || sales.some(isDemo);
  if (f) {
    root.append(
      h(
        'div',
        { class: 'sales-block' },
        h('h3', {}, `Focus for round ${f.round}`, ' ', focusDemo ? dataBadge({ source: 'demo' }) : f.testData ? testBadge() : null),
        focusDemo ? demoBanner() : null,
        f.reasons?.length
          ? h('ul', { class: 'sales-reasons' }, ...f.reasons.map((r) => h('li', {}, r)))
          : h('p', { class: 'muted' }, 'No sales yet, so no change of direction.'),
        h(
          'div',
          { class: 'grid grid-3' },
          h('div', { class: 'card' }, h('div', { class: 'stat-label' }, 'Topics'), weightChips(f.topics)),
          h('div', { class: 'card' }, h('div', { class: 'stat-label' }, 'Intents'), weightChips(f.intents)),
          h('div', { class: 'card' }, h('div', { class: 'stat-label' }, 'Source kinds'), weightChips(f.sourceKinds)),
        ),
        f.basedOn?.length
          ? h('p', { class: 'small muted' }, 'Based on: ', f.basedOn.map((b) => { const cur = (a.sales || []).find((s) => s.domain === b.domain)?.currency; const amount = cur ? money(b.earningsCents, cur) : (b.earningsCents / 100).toFixed(2); return `${b.domain} (${b.conversions} conversions, ${amount})`; }).join('; '))
          : null,
        h('div', { class: 'row sales-cta' }, h('button', { class: 'primary', disabled: ui.rerunning, onclick: rerun }, ui.rerunning ? 'Starting…' : 'Run next round')),
      ),
    );
  }

  if (a.parentId && ctx.previous?.ranking && a.ranking) {
    const sf = a.simulation?.focus;
    root.append(
      h(
        'div',
        { class: 'sales-block' },
        h('h3', {}, `What changed since round ${a.round - 1}`),
        focusDemo ? demoBanner() : null,
        sf?.reasons?.length ? h('ul', { class: 'sales-reasons' }, ...sf.reasons.map((r) => h('li', {}, r))) : null,
        changes(a, ctx.previous),
      ),
    );
  }
}
