// Section: 2 · Simulation. Shows: Live progress.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead } from '../ui.js';

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  if (!a) return;
  root.append(sectionHead('2 · Simulation', '2 · Simulation'.replace(/^\d+ · /, ''), 'Not built yet.'));
}
