// Section: 1 · Product. Shows: Product form + earlier analyses.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead } from '../ui.js';

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  if (!a) return;
  root.append(sectionHead('1 · Product', '1 · Product'.replace(/^\d+ · /, ''), 'Not built yet.'));
}
