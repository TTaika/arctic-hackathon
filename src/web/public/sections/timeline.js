// Section: 4 · Who showed up over time. Shows: metrics.timeline x simulation.dates.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead } from '../ui.js';

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  if (!a) return;
  root.append(sectionHead('4 · Who showed up over time', '4 · Who showed up over time'.replace(/^\d+ · /, ''), 'Not built yet.'));
}
