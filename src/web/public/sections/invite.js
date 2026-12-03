// Section: 6 · Invite. Shows: CREEM invitations.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead } from '../ui.js';

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  if (!a) return;
  root.append(sectionHead('6 · Invite', '6 · Invite'.replace(/^\d+ · /, ''), 'Not built yet.'));
}
