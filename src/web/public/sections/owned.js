// Section: 8 · Own pages to fix. Shows: ranking.ownedAdvice.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead, empty } from '../ui.js';

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  if (!a || !a.ranking) return;
  const items = a.ranking.ownedAdvice || [];
  root.append(sectionHead('8 · Own pages to fix', 'Your own pages', 'Pages you control that decide how agents read you.'));
  if (!items.length) {
    root.append(empty('No advice for your own pages', 'The simulation found nothing to fix on pages you control.'));
    return;
  }
  root.append(
    h(
      'div',
      { class: 'owned-list' },
      items.map((it) =>
        h(
          'div',
          { class: 'card owned-item' },
          h(
            'div',
            { class: 'owned-page' },
            it.url ? h('a', { href: it.url, target: '_blank', rel: 'noopener' }, it.url) : h('span', { class: 'badge badge-warn' }, 'Missing page'),
          ),
          h('h3', {}, it.issue),
          h('p', {}, it.advice),
          it.evidence?.length
            ? h('div', { class: 'owned-evidence small muted' }, 'Seen in: ', ...it.evidence.map((q) => h('span', { class: 'owned-q' }, q)))
            : null,
        ),
      ),
    ),
  );
}
