// App shell: state, URL routing, polling, and calling each section's render().
//
// Section contract (src/web/public/sections/<name>.js):
//   export function render(root, ctx) -> void
//   - root: the <section> element. Clear it and fill it. Leave it empty to hide the section.
//   - ctx: see makeCtx() below. Never mutate ctx.analysis; call ctx.setAnalysis() with a new object.
//   - Keep UI-only state (expanded rows, sort order) in ctx.ui[<section name>] so it survives re-renders.
import { api, mockMode } from './api.js';
import { h, toast, errorBox, badge } from './ui.js';
import * as start from './sections/start.js';
import * as progress from './sections/progress.js';
import * as visibility from './sections/visibility.js';
import * as timeline from './sections/timeline.js';
import * as sources from './sections/sources.js';
import * as invite from './sections/invite.js';
import * as sales from './sections/sales.js';
import * as owned from './sections/owned.js';
import * as health from './sections/health.js';
import * as pricing from './sections/pricing.js';
import * as watch from './sections/watch.js';
import * as decisions from './sections/decisions.js';
import * as glance from './sections/glance.js';
import { buyEstimateNote } from './sections/glance.js';
import * as trend from './sections/trend.js';

const SECTIONS = [
  ['start', start, 'Product'],
  ['glance', glance, 'At a glance'],
  ['progress', progress, 'Simulation'],
  ['visibility', visibility, 'Visibility'],
  ['decisions', decisions, 'Purchases'],
  ['trend', trend, 'Bought over time'],
  ['timeline', timeline, 'Over time'],
  ['sources', sources, 'Sources'],
  ['invite', invite, 'Invite'],
  ['sales', sales, 'Sales'],
  ['owned', owned, 'Own pages'],
  ['watch', watch, 'Watch'],
  ['pricing', pricing, 'Pricing'],
];

const state = {
  /** @type {import('../../../shared/types').Analysis | null} */
  analysis: null,
  /** @type {import('../../../shared/types').AnalysisSummary[]} */
  list: [],
  /** Analysis loaded just before a rerun, to show what changed between rounds. */
  previous: null,
  loadError: null,
  selected: new Set(),
  ui: {},
  /** Detail sections open (?details=1). The default view of a finished analysis is the summary only. */
  details: new URLSearchParams(location.search).get('details') === '1',
};

/** Always shown: the product line and the summary. Every other section is a detail. */
const SUMMARY = new Set(['start', 'glance']);

let pollTimer = null;

/**
 * The summary view applies to a finished analysis that has headline numbers. Running analyses keep
 * their progress view; analyses without `opportunity` (old servers) show every section as before.
 */
function summaryMode() {
  const a = state.analysis;
  return Boolean(a && a.status === 'done' && a.opportunity);
}

function setDetails(open) {
  state.details = open;
  history.replaceState(history.state, '', urlWith({ details: open ? '1' : null }));
  renderAll();
}

function urlWith(params) {
  const u = new URL(location.href);
  for (const [k, v] of Object.entries(params)) {
    if (v == null) u.searchParams.delete(k);
    else u.searchParams.set(k, v);
  }
  return u;
}

const ctx = {
  api,
  mock: mockMode,
  get analysis() {
    return state.analysis;
  },
  get list() {
    return state.list;
  },
  /** The parent round, loaded when analysis.parentId is set. Null otherwise. */
  get previous() {
    return state.previous;
  },
  /**
   * 'demo' or 'creem' (contract v7). Demo is the default: invitations and sales are test data made by the app.
   * From the analysis, else from GET /api/health, else 'demo'.
   */
  get affiliateMode() {
    return state.analysis?.affiliateMode ?? state.ui.health?.data?.affiliateMode ?? 'demo';
  },
  /** Domains chosen for invitation. Shared by the sources table and the invite section. */
  selected: state.selected,
  ui: state.ui,
  toast,
  /** Open an analysis by id (pushes ?id= to the URL) and poll it until done. */
  open: (id) => openAnalysis(id),
  /** Replace the current analysis (e.g. after sync-sales) and re-render. */
  setAnalysis(a) {
    state.analysis = a;
    renderAll();
  },
  /** Merge a partial update into the current analysis and re-render. */
  patchAnalysis(patch) {
    state.analysis = { ...state.analysis, ...patch };
    renderAll();
  },
  async refreshList() {
    try {
      state.list = await api.listAnalyses();
    } catch (e) {
      toast(`Could not load earlier analyses: ${e.message}`, 'error');
    }
    renderAll();
  },
  rerender: () => renderAll(),
  /** Scroll to a section by name, e.g. ctx.scrollTo('sources'). Opens the details first if it is one. */
  scrollTo: (name) => {
    if (!SUMMARY.has(name) && summaryMode() && !state.details) setDetails(true);
    document.getElementById(`sec-${name}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
  get detailsOpen() {
    return state.details;
  },
};

async function openAnalysis(id, push = true) {
  clearTimeout(pollTimer);
  if (push) history.pushState({}, '', urlWith({ id }));
  state.selected.clear();
  state.previous = null;
  state.loadError = null;
  await poll(id, true);
}

async function poll(id, first = false) {
  try {
    const a = await api.getAnalysis(id);
    state.analysis = a;
    state.loadError = null;
    if (first && a.parentId) api.getAnalysis(a.parentId).then((p) => ((state.previous = p), renderAll())).catch(() => {});
    if (a.status !== 'done' && a.status !== 'error') pollTimer = setTimeout(() => poll(id), 1000);
    else if (!first) {
      ctx.refreshList();
      if (a.status === 'done') toast('Analysis finished.', 'ok');
    }
  } catch (e) {
    state.loadError = e.message;
    if (!first) pollTimer = setTimeout(() => poll(id), 2000);
  }
  renderAll();
}

function renderBanner() {
  const el = document.getElementById('banner');
  el.replaceChildren();
  if (mockMode) el.append(h('div', { class: 'banner banner-mock' }, `Mock data (?mock=${mockMode}). Nothing here comes from Keenable or CREEM.`));
  if (state.loadError) el.append(errorBox('Could not load this analysis', state.loadError));
}

function renderNav() {
  const nav = document.getElementById('steps');
  // In the summary view there is no nav row; it lists the detail sections only while they are open.
  const showNav = !summaryMode() || state.details;
  nav.hidden = !showNav;
  nav.replaceChildren(
    ...(showNav
      ? SECTIONS.filter(([name]) => !SUMMARY.has(name) && !document.getElementById(`sec-${name}`)?.hidden).map(([name, , label]) =>
          h('a', { href: `#sec-${name}`, onclick: (e) => (e.preventDefault(), ctx.scrollTo(name)) }, label),
        )
      : []),
  );
  const right = document.getElementById('topbar-right');
  const a = state.analysis;
  right.replaceChildren(a ? h('span', { class: 'muted' }, a.input.name, ' · round ', String(a.round), ' ', badge(a.status, a.status)) : '');
}

function renderAll() {
  renderBanner();
  try {
    health.render(document.getElementById('health'), ctx);
  } catch (e) {
    console.error('health failed', e);
  }
  for (const [name, mod] of SECTIONS) {
    const root = document.getElementById(`sec-${name}`);
    try {
      mod.render(root, ctx);
    } catch (e) {
      console.error(`section ${name} failed`, e);
      root.replaceChildren(errorBox(`The ${name} section could not render`, e.message));
    }
    root.hidden = !root.childElementCount || (summaryMode() && !state.details && !SUMMARY.has(name));
  }
  renderDetailsToggle();
  numberSteps();
  renderNav();
}

/**
 * The one "Research & sources" button between the summary and the detail sections. While the
 * details are open, the caption that qualifies the summary's "up to" numbers sits right under it.
 */
function renderDetailsToggle() {
  const el = document.getElementById('details-toggle');
  el.replaceChildren();
  el.hidden = !summaryMode();
  if (el.hidden) return;
  el.append(
    h(
      'button',
      { class: state.details ? '' : 'primary', 'aria-expanded': String(state.details), onclick: () => setDetails(!state.details) },
      state.details ? 'Hide research & sources' : 'Research & sources',
    ),
    ...(state.details
      ? [
          h(
            'p',
            { class: 'small muted details-caption' },
            'Upper bound, counted from the searches: it assumes each proposed affiliate covers you on the pages agents already read. Not a sales forecast.',
          ),
          ...[buyEstimateNote(state.analysis?.opportunity)].filter(Boolean).map((t) => h('p', { class: 'small muted details-caption' }, t)),
        ]
      : []),
  );
}

window.addEventListener('popstate', () => {
  const id = new URLSearchParams(location.search).get('id');
  if (id) openAnalysis(id, false);
  else {
    clearTimeout(pollTimer);
    state.analysis = null;
    renderAll();
  }
});

const initialId = new URLSearchParams(location.search).get('id');
renderAll();
ctx.refreshList();
if (initialId) openAnalysis(initialId, false);

/** Number the visible sections 1, 2, 3... in page order, so sections never hard-code their step number. */
function numberSteps() {
  let n = 0;
  for (const [name] of SECTIONS) {
    const root = document.getElementById(`sec-${name}`);
    if (root.hidden) continue;
    if (summaryMode() && SUMMARY.has(name)) {
      // The summary carries no step numbers.
      const eb = root.querySelector('.eyebrow');
      if (eb) eb.textContent = eb.textContent.replace(/^\s*\d+\s*·\s*/, '');
      continue;
    }
    n++;
    const eyebrow = root.querySelector('.eyebrow');
    if (eyebrow) eyebrow.textContent = `${n} · ${eyebrow.textContent.replace(/^\s*\d+\s*·\s*/, '')}`;
  }
}
