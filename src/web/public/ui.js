// Small DOM and formatting helpers shared by all sections. No framework.

/** Escape text for innerHTML. Use for every value that comes from the API. */
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Create an element: h('div', {class: 'x', onclick}, child, 'text', ...). */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** 0..1 -> "42 %". */
export const pct = (v, digits = 0) => (v == null || Number.isNaN(v) ? '–' : `${(v * 100).toFixed(digits)} %`);
export const num = (v, digits = 0) => (v == null || Number.isNaN(v) ? '–' : Number(v).toFixed(digits));
export const money = (cents, currency = 'EUR') =>
  cents == null ? '–' : new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(cents / 100);
/** 'YYYY-MM-DD' -> 'Mar 2026'. */
export const month = (d) => (d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '–');
export const date = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');

/** Section header: title, optional subtitle and right-side nodes. */
export function sectionHead(step, title, subtitle, ...right) {
  return h(
    'div',
    { class: 'section-head' },
    h('div', {}, h('div', { class: 'eyebrow' }, step), h('h2', {}, title), subtitle ? h('p', { class: 'muted' }, subtitle) : null),
    h('div', { class: 'section-head-right' }, ...right),
  );
}

/** Honest empty state. */
export const empty = (title, detail) => h('div', { class: 'empty' }, h('strong', {}, title), detail ? h('p', {}, detail) : null);
export const errorBox = (title, detail) => h('div', { class: 'error-box' }, h('strong', {}, title), detail ? h('p', {}, detail) : null);
/** "TEST DATA" pill for everything that comes from CREEM test mode. */
export const testBadge = (label = 'CREEM test data') => h('span', { class: 'badge badge-test', title: 'From CREEM test mode, not real money' }, label);
export const badge = (text, kind = '') => h('span', { class: `badge ${kind ? 'badge-' + kind : ''}` }, text);

/** Tiny inline SVG sparkline of numbers. */
export function sparkline(values, { width = 96, height = 24, cls = 'spark' } = {}) {
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(height - 2 - (v / max) * (height - 4)).toFixed(1)}`).join(' ');
  const svg = `<svg class="${cls}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true"><polyline fill="none" stroke="currentColor" stroke-width="1.5" points="${pts}"/></svg>`;
  return h('span', { html: svg });
}

export function toast(text, kind = 'info') {
  const el = h('div', { class: `toast toast-${kind}` }, text);
  document.getElementById('toasts')?.append(el);
  setTimeout(() => el.remove(), 5000);
}

/** True when a record (InviteResult, AffiliateSales, Focus basis) is app-made demo data (contract v7). */
export const isDemo = (rec) => rec?.source === 'demo';

/** Label for test data: "Test data" for demo records, "CREEM test data" for CREEM test mode. */
export const dataBadge = (rec) =>
  isDemo(rec)
    ? h('span', { class: 'badge badge-test', title: 'Made by this app to show the loop. CREEM did not report it.' }, 'Test data')
    : testBadge();

/** The one plain banner shown wherever demo affiliate data appears (contract v7). */
export const demoBanner = () =>
  h(
    'div',
    { class: 'demo-banner' },
    h('strong', {}, 'Test data. '),
    "CREEM's affiliate program runs in live mode only, so no invitation was sent and no sale happened. These numbers were made by this app to show the loop; CREEM did not report them.",
  );
