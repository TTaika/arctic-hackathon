// Section: 5 · Ranked independent sources. Shows: score, breakdown, reasons, evidence, offer.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead } from '../ui.js';

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  if (!a) return;
  root.append(sectionHead('5 · Ranked independent sources', '5 · Ranked independent sources'.replace(/^\d+ · /, ''), 'Not built yet.'));
}
