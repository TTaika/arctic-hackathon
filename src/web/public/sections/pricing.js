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
          t.name === 'Subscription' ? subscribeBlock(ctx) : null,
        ),
      ),
    ),
    h(
      'p',
      { class: 'small muted' },
      "We earn when the program sells, and CREEM's commission data makes the fee auditable. We sell our own subscription through CREEM too.",
    ),
  );
}

/** @param {any} ctx */
function subscribeBlock(ctx) {
  const btn = h('button', { class: 'pricing-subscribe', type: 'button' }, 'Subscribe');
  const out = h('div', { class: 'pricing-checkout small' });
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'Opening checkout...';
    out.replaceChildren();
    try {
      const { checkoutUrl, mode } = await ctx.api.subscribeCheckout();
      window.open(checkoutUrl, '_blank', 'noopener');
      out.append(h('a', { href: checkoutUrl, target: '_blank', rel: 'noopener' }, 'Open checkout'));
      if (mode === 'test') {
        out.append(
          h('p', { class: 'muted' }, 'CREEM test mode: pay with test card 4111 1111 1111 1111, no real money'),
        );
      }
    } catch (e) {
      out.append(h('p', { class: 'pricing-error' }, 'Checkout is not available right now. Try again later.'));
    } finally {
      btn.disabled = false;
      btn.textContent = 'Subscribe';
    }
  });
  return h('div', {}, btn, out);
}
