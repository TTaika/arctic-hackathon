// Section: 10 · Pricing. Our own pricing proposal for customers (PLAN.md, "Pricing proposal").
// Contract: see the header of ../app.js.
import { h, sectionHead } from '../ui.js';

const TIERS = [
  { name: 'Free', price: 'Free', detail: 'One visibility report per product.' },
  {
    name: 'Subscription',
    price: '149 EUR / month',
    detail: 'Per product: continuous simulation, ranked sources, own-page advice, invitations.',
  },
  {
    name: 'Performance fee',
    price: '3 % of sales',
    detail: 'Of affiliate-attributed sales reported by CREEM. Our own subscription is sold through CREEM.',
  },
];

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  if (!a || a.status !== 'done') return;
  root.append(
    sectionHead('10 · Pricing', 'Pricing', 'Our proposal for customers.'),
    h(
      'div',
      { class: 'pricing-tiers' },
      ...TIERS.map((t) =>
        h(
          'div',
          { class: 'pricing-tier' },
          h('div', { class: 'eyebrow' }, t.name),
          h('div', { class: 'pricing-price' }, t.price),
          h('p', { class: 'small muted' }, t.detail),
        ),
      ),
    ),
    h(
      'p',
      { class: 'small muted' },
      "We earn when the program sells, and CREEM's commission data makes the fee auditable.",
    ),
  );
}
