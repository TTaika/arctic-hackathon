// Section: 2 · Simulation. Shows: Live progress.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead, badge, errorBox } from '../ui.js';

const STEPS = [
  ['profiling', 'Profiling the product'],
  ['generating-queries', 'Writing the searches'],
  ['searching', 'Searching'],
  ['ranking', 'Ranking sources'],
];

const METHOD_TEXT = {
  'time-machine': 'Keenable Time Machine: the web as it stood on each date.',
  'published-before':
    'A weaker stand-in: a normal search limited to pages published before each date. Pages edited or removed since are not replayed as they were.',
  live: "Live search on today's index.",
};

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  if (!a) return;

  if (a.status === 'error') {
    root.append(
      sectionHead('2 · Simulation', 'Simulation failed'),
      errorBox('The analysis stopped with an error', a.error || 'No error message was returned.'),
    );
    return;
  }

  if (a.status !== 'done') {
    const idx = Math.max(0, STEPS.findIndex(([k]) => k === a.status));
    const p = a.progress || { done: 0, total: 0, label: '' };
    const ratio = p.total > 0 ? Math.min(1, p.done / p.total) : 0;
    root.append(
      sectionHead('2 · Simulation', 'Simulating what agents see', 'This page updates by itself.'),
      h(
        'ol',
        { class: 'progress-steps' },
        STEPS.map(([, label], i) =>
          h(
            'li',
            { class: i < idx ? 'is-done' : i === idx ? 'is-current' : '' },
            h('span', { class: 'progress-dot' }, i < idx ? '✓' : String(i + 1)),
            label,
          ),
        ),
      ),
      ...(a.status === 'queued' ? [h('p', { class: 'muted' }, 'Queued, waiting to start.')] : []),
      h('div', { class: 'bar progress-bar' }, h('span', { style: `width:${(ratio * 100).toFixed(1)}%` })),
      h('div', { class: 'small muted' }, p.total > 0 ? `${p.done} of ${p.total}` : 'Starting', p.label ? ` · ${p.label}` : ''),
    );
    return;
  }

  const sim = a.simulation;
  if (!sim) {
    root.append(sectionHead('2 · Simulation', 'Simulation'), h('p', { class: 'muted' }, 'This analysis finished without simulation data.'));
    return;
  }
  const s = sim.stats;
  const methods = Object.entries(s.byMethod || {}).filter(([, n]) => n);
  const notes = sim.notes || [];
  root.append(
    sectionHead('2 · Simulation', 'Simulation', null),
    h(
      'div',
      { class: 'progress-summary' },
      h('strong', {}, `${s.done} of ${s.planned} searches done`),
      s.failed ? badge(`${s.failed} failed`, 'bad') : null,
      s.empty ? badge(`${s.empty} empty`, 'warn') : null,
      ...methods.map(([m, n]) => badge(`${n} × ${m}`, m)),
    ),
    ...(methods.length
      ? [h('div', { class: 'progress-methods small muted' }, methods.map(([m]) => h('p', {}, h('strong', {}, `${m}: `), METHOD_TEXT[m] || '')))]
      : []),
    ...(notes.length ? [h('div', { class: 'progress-notes' }, notes.map((n) => h('p', { class: 'note' }, n)))] : []),
  );
}
