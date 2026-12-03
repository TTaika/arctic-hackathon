// Section: 1 · Product. Shows: Product form + earlier analyses.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead, badge, date } from '../ui.js';

/** The form is built once and kept in ctx.ui.start, so polling re-renders never wipe what the user typed. */
function buildForm(ctx, ui) {
  const f = {
    name: h('input', { name: 'name', placeholder: 'Plausible Analytics', required: true }),
    url: h('input', { name: 'url', type: 'url', placeholder: 'https://plausible.io', required: true }),
    description: h('input', { name: 'description', placeholder: 'Optional: one line about what it does' }),
    competitors: h('input', { name: 'competitors', placeholder: 'Optional: competitors, comma separated' }),
  };
  const submit = h('button', { class: 'primary', type: 'submit' }, 'Analyse visibility');
  const error = h('div', { class: 'start-error', hidden: true });
  const form = h(
    'form',
    {
      class: 'start-form',
      onsubmit: async (e) => {
        e.preventDefault();
        const product = { name: f.name.value.trim(), url: f.url.value.trim() };
        if (f.description.value.trim()) product.description = f.description.value.trim();
        const comps = f.competitors.value.split(',').map((s) => s.trim()).filter(Boolean);
        if (comps.length) product.competitors = comps;
        submit.disabled = true;
        error.hidden = true;
        try {
          const { id } = await ctx.api.createAnalysis(product);
          ui.newOpen = false;
          ctx.refreshList();
          ctx.open(id);
        } catch (err) {
          error.textContent = `Could not start the analysis: ${err.message}`;
          error.hidden = false;
        } finally {
          submit.disabled = false;
        }
      },
    },
    h(
      'div',
      { class: 'start-fields' },
      h('label', {}, 'Product name', f.name),
      h('label', {}, 'Product URL', f.url),
      h('label', {}, 'Description', f.description),
      h('label', {}, 'Competitors', f.competitors),
    ),
    h('div', { class: 'row' }, submit),
    error,
  );
  ui.form = form;
  return form;
}

function listView(ctx) {
  const a = ctx.analysis;
  const items = ctx.list || [];
  if (!items.length) return h('p', { class: 'muted small start-list' }, 'No earlier analyses yet.');
  return h(
    'div',
    { class: 'start-list' },
    h('h3', {}, 'Earlier analyses'),
    h(
      'table',
      {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Product'), h('th', {}, 'Started'), h('th', {}, 'Round'), h('th', {}, 'Status'))),
      h(
        'tbody',
        {},
        items.map((it) =>
          h(
            'tr',
            {
              class: `start-item${a && a.id === it.id ? ' is-open' : ''}`,
              tabindex: '0',
              onclick: () => {
                ctx.ui.start.newOpen = false;
                ctx.open(it.id);
              },
              onkeydown: (e) => e.key === 'Enter' && ctx.open(it.id),
            },
            h('td', {}, h('strong', {}, it.name)),
            h('td', { class: 'muted' }, date(it.createdAt)),
            h('td', {}, String(it.round)),
            h('td', {}, badge(it.status, it.status)),
          ),
        ),
      ),
    ),
  );
}

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const ui = (ctx.ui.start ||= { newOpen: false });
  const a = ctx.analysis;
  root.replaceChildren();

  if (a && !ui.newOpen) {
    root.append(
      h(
        'div',
        { class: 'start-compact' },
        h(
          'div',
          {},
          h('span', { class: 'eyebrow' }, '1 · Product'),
          ' ',
          h('strong', {}, a.input.name),
          ' ',
          h('span', { class: 'muted' }, a.input.url),
          a.input.description ? h('span', { class: 'muted' }, ` · ${a.input.description}`) : null,
        ),
        h('button', { class: 'link', onclick: () => ((ui.newOpen = true), ctx.rerender()) }, 'New analysis'),
      ),
    );
    return;
  }

  root.append(
    sectionHead(
      '1 · Product',
      'Which product should buying agents find?',
      'We replay the searches an agent would run and show which sources it reads.',
      a ? h('button', { class: 'link', onclick: () => ((ui.newOpen = false), ctx.rerender()) }, 'Cancel') : null,
    ),
    ui.form || buildForm(ctx, ui),
    listView(ctx),
  );
}
