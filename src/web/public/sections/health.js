// Top-bar status chips: Keenable key / Time Machine, LLM, CREEM mode, invite inbox. From GET /api/health.
// Rendered into #health in the top bar on every re-render. Fetch once, keep the result in ctx.ui.health.
import { h } from '../ui.js';

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  root.replaceChildren();
}
