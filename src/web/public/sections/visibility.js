// Section: 3 · Visibility today. Shows: ranking.visibility.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead } from '../ui.js';

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  if (!a) return;
  root.append(sectionHead('3 · Visibility today', '3 · Visibility today'.replace(/^\d+ · /, ''), 'Not built yet.'));
}
