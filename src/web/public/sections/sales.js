// Section: 7 · Sales feedback. Shows: sync-sales, focus, rerun.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead } from '../ui.js';

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  if (!a) return;
  root.append(sectionHead('7 · Sales feedback', '7 · Sales feedback'.replace(/^\d+ · /, ''), 'Not built yet.'));
}
