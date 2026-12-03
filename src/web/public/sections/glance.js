// Section: At a glance (contract v8). The headline numbers from analysis.opportunity.
// Hidden when the server does not send `opportunity` (old servers, unfinished analyses).
import { h, badge, isDemo } from '../ui.js';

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

/** One figure in the find and buy cards: optional label, the big percentage, a note under it. */
function figure(label, share, note, up = false) {
  return h(
    'div',
    { class: 'glance-figure-block' },
    label ? h('div', { class: 'glance-fig-label' }, label) : null,
    h('div', { class: `glance-fig-value${up ? ' glance-up' : ''}` }, share == null ? '–' : p(share)),
    h('div', { class: 'glance-fig-note' }, note || '\u00a0'),
  );
}

/** The two-column body shared by the find and buy cards: Today → with the proposed affiliates. */
function compare(left, right, affiliates) {
  return h(
    'div',
    { class: 'glance-compare' },
    h('div', { class: 'glance-col' }, h('div', { class: 'glance-col-title' }, 'Today'), ...left),
    h('div', { class: 'glance-arrow', 'aria-hidden': 'true' }, '→'),
    h('div', { class: 'glance-col' }, h('div', { class: 'glance-col-title' }, `With the ${n(affiliates)} proposed affiliates: up to`), ...right),
  );
}

function howManyFind(f) {
  const gain = Math.round((f.withAffiliatesShare - f.nowShare) * 100);
  const multiple = f.nowShare > 0 ? (f.withAffiliatesShare / f.nowShare).toFixed(1) : null;
  return h(
    'div',
    { class: 'card glance-card glance-big' },
    h('h3', {}, 'How many more agents could find you'),
    compare(
      [figure('Searches with your pages', f.nowShare, `${n(f.now)} of ${n(f.searches)} searches`)],
      [figure('Searches with your pages', f.withAffiliatesShare, `${n(f.withAffiliates)} of ${n(f.searches)} searches`, true)],
      f.affiliates,
    ),
    h(
      'div',
      { class: 'glance-foot' },
      h('p', { class: 'glance-gain' }, `+${gain} percentage points`, multiple ? ` · ${multiple}× today's reach` : ''),
      h('p', { class: 'glance-fig-note' }, `Ceiling with every independent source: ${p(f.withAllIndependentShare)} (${n(f.withAllIndependent)} searches)`),
    ),
  );
}

function howManyBuy(b, f) {
  // v11: the second column is the estimate with all proposed affiliates on board; its counts are
  // rounded estimates, hence the "≈".
  const w = b.withAffiliates;
  return h(
    'div',
    { class: 'card glance-card glance-big' },
    h('h3', {}, 'How many more could buy'),
    compare(
      [
        figure('Bought', b.nowShare, `${n(b.now)} of ${n(b.total)} simulated purchases`),
        figure('Considered', b.consideredShare, `${n(b.considered)} of ${n(b.total)}`),
      ],
      [
        figure('Bought', w ? w.boughtShare : null, w ? `≈ ${n(w.bought)} of ${n(b.total)} simulated purchases` : '', true),
        figure('Considered', w ? w.consideredShare : null, w ? `≈ ${n(w.considered)} of ${n(b.total)}` : '', true),
      ],
      f.affiliates,
    ),
  );
}

/**
 * v12. The measured constant for the pitch: how much more often the agent buys when it finds the
 * product's own pages. Null without `basis` or when the not-found rate is 0 (no ratio).
 */
function foundVsNotFound(basis) {
  if (!basis || !(basis.boughtWhenNotFound > 0)) return null;
  const ratio = (basis.boughtWhenFound / basis.boughtWhenNotFound).toFixed(1);
  return h(
    'div',
    { class: 'glance-band' },
    h(
      'p',
      { class: 'glance-band-line' },
      'An agent that finds your own pages buys ',
      h('strong', {}, `${ratio}× as often`),
      `: ${p(basis.boughtWhenFound)} of purchases against ${p(basis.boughtWhenNotFound)}.`,
    ),
    h('p', { class: 'glance-fig-note' }, `Measured over ${n(basis.purchases)} simulated purchases of ${n(basis.products)} product${basis.products === 1 ? '' : 's'}.`),
  );
}

/**
 * The sentence that qualifies the buy card's estimate. Shown in the details area (app.js), next to
 * the "Upper bound" caption, so the summary stays short. Null without the numbers it needs.
 */
export function buyEstimateNote(o) {
  const b = o?.bought;
  const f = o?.found;
  if (!b?.withAffiliates || !f) return null;
  if (b.basis) return 'Purchases with affiliates are an estimate: each search the affiliates add counts with the measured difference between finding and not finding your pages.';
  const searchGain = Math.round((f.withAffiliatesShare - f.nowShare) * 100);
  return `Estimate from simulated buying agents: the affiliates add you to ${searchGain} % more searches, and the agent buys at today's rate when it considers you (${n(b.now)} of ${n(b.considered)}).`;
}

function bestAffiliates(o, ctx) {
  const ui = (ctx.ui.glance ??= {});
  const all = o.best || [];
  const top = ui.showAll ? all : all.slice(0, 3);
  // The first reason sentence of each source, from the ranking.
  const reasonOf = new Map((ctx.analysis?.ranking?.sources || []).map((s) => [s.domain, (s.reasons || [])[0]]));
  // Bars scale by the searches a source appears in; the part without any own page is drawn stronger.
  const max = Math.max(1, ...all.map((b) => b.searches || 0));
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
    all.length
      ? h(
          'div',
          { class: 'row glance-best-actions' },
          all.length > 3 ? h('button', { onclick: () => ((ui.showAll = !ui.showAll), ctx.rerender()) }, ui.showAll ? 'Show less' : 'Show more') : null,
          h('button', { class: 'primary', onclick: () => openMessage(ctx, all.slice(0, 3).map((b) => b.domain)) }, 'Draft message & send'),
        )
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
      h('div', { class: 'grid grid-2' }, howManyFind(o.found), o.bought ? howManyBuy(o.bought, o.found) : null),
      foundVsNotFound(o.bought?.basis),
      bestAffiliates(o, ctx),
    ),
  );
}

// ---------- "Draft message & send" popup ----------

const EXAMPLE = (domain, product) =>
  `Hi ${domain} team,\n\nAI buying agents keep reading your pages when people ask about tools like ${product}. We would like to offer you a commission on every sale you refer through a CREEM referral link.\n\nIf you accept, please state the commission on the page, so readers and agents know the recommendation is paid.\n\nBest regards,\nThe ${product} team`;

/**
 * A modal outside the re-rendered sections, so the editable text survives re-renders.
 * Drafts come from POST /api/analyses/:id/outreach; "Send" calls POST /api/analyses/:id/invites with the top 3.
 * In demo affiliate mode nothing is sent and the result says so.
 */
function openMessage(ctx, domains) {
  const a = ctx.analysis;
  if (!a || !domains.length) return;
  document.querySelector('.glance-modal')?.remove();
  const drafts = new Map();
  let current = domains[0];

  const title = h('h3', {});
  const status = h('p', { class: 'small muted' });
  const area = h('textarea', { class: 'glance-modal-text', rows: '14', 'aria-label': 'Message text' });
  const result = h('div', { class: 'glance-modal-result' });
  const select =
    domains.length > 1
      ? h('select', { 'aria-label': 'Affiliate', onchange: (e) => show(e.target.value) }, domains.map((d) => h('option', { value: d }, d)))
      : null;
  const send = h('button', { class: 'primary', onclick: () => doSend() }, 'Send');
  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => e.key === 'Escape' && close();
  const overlay = h(
    'div',
    { class: 'glance-modal', role: 'dialog', 'aria-modal': 'true', onclick: (e) => e.target === overlay && close() },
    h(
      'div',
      { class: 'glance-modal-box' },
      h('div', { class: 'glance-modal-head' }, title, h('button', { class: 'link', 'aria-label': 'Close', onclick: close }, 'Close ✕')),
      select ? h('label', {}, 'Affiliate', select) : null,
      status,
      area,
      h('p', { class: 'small muted' }, `"Send" invites the top ${domains.length} affiliates (${domains.join(', ')}). Partners disclose that they earn a commission.`),
      h('div', { class: 'row' }, send),
      result,
    ),
  );
  document.body.append(overlay);
  document.addEventListener('keydown', onKey);

  async function show(domain) {
    if (drafts.has(current)) drafts.get(current).text = area.value;
    current = domain;
    title.textContent = `Message to ${domain}`;
    let d = drafts.get(domain);
    if (!d) {
      d = { text: '', note: 'Drafting…', loading: true };
      drafts.set(domain, d);
      render();
      try {
        const o = await ctx.api.outreach(a.id, domain);
        d.text = `Subject: ${o.subject}\n\n${o.body}`;
        d.note = 'Draft for you to edit.';
      } catch {
        d.text = EXAMPLE(domain, a.input?.name || 'our product');
        d.note = 'Example text: the draft could not be made.';
      }
      d.loading = false;
    }
    if (current === domain) render();
  }
  function render() {
    const d = drafts.get(current);
    status.textContent = d.note;
    area.value = d.text;
    area.disabled = d.loading;
  }
  async function doSend() {
    send.disabled = true;
    send.textContent = 'Sending…';
    result.replaceChildren();
    try {
      const res = await ctx.api.sendInvites(a.id, domains);
      const byDomain = new Map((ctx.analysis?.invites || []).map((i) => [i.domain, i]));
      for (const r of res) byDomain.set(r.domain, r);
      ctx.patchAnalysis({ invites: [...byDomain.values()] });
      const demo = ctx.affiliateMode === 'demo' || res.some(isDemo);
      const ok = res.filter((r) => r.status !== 'failed');
      const failed = res.filter((r) => r.status === 'failed');
      result.append(
        h(
          'p',
          { class: demo ? 'demo-banner' : 'note' },
          demo
            ? `Test data: ${ok.length} test invitation${ok.length === 1 ? '' : 's'} created, nothing was sent.`
            : `${ok.length} CREEM invitation${ok.length === 1 ? '' : 's'} sent to our own inbox aliases.`,
        ),
        ...(failed.length ? [h('p', { class: 'small', style: 'color:var(--bad)' }, failed.map((r) => `${r.domain}: ${r.error || 'failed'}`).join('; '))] : []),
      );
    } catch (e) {
      result.append(h('p', { class: 'small', style: 'color:var(--bad)' }, `Could not create the invitations: ${e.message}`));
    } finally {
      send.disabled = false;
      send.textContent = 'Send';
    }
  }
  show(current);
  area.focus();
}
