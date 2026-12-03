// Section: 8 · Own pages to fix. Shows: ranking.ownedAdvice.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead } from '../ui.js';

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  if (!a) return;
  root.append(sectionHead('8 · Own pages to fix', '8 · Own pages to fix'.replace(/^\d+ · /, ''), 'Not built yet.'));
}
