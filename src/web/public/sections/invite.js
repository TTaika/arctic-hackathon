// Section: 6 · Invite. Shows: CREEM invitations.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead, empty, errorBox, badge, dataBadge, isDemo, demoBanner, toast } from '../ui.js';

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  if (!a || !a.ranking) return;
  const ui = (ctx.ui.invite ??= { sending: false, error: null, drafts: {} });
  ui.drafts ??= {};
  const bySource = new Map(a.ranking.sources.map((s) => [s.domain, s]));
  const selected = [...ctx.selected];
  const invites = a.invites ?? [];
  const demo = ctx.affiliateMode === 'demo';

  async function send() {
    ui.sending = true;
    ui.error = null;
    ctx.rerender();
    try {
      const results = await ctx.api.sendInvites(a.id, selected);
      const merged = new Map((ctx.analysis.invites ?? []).map((i) => [i.domain, i]));
      for (const r of results) merged.set(r.domain, r);
      ui.sending = false;
      ctx.patchAnalysis({ invites: [...merged.values()] });
      const failed = results.filter((r) => r.status === 'failed').length;
      toast(`${results.length - failed} invitation(s) ${demo ? 'created' : 'sent'}${failed ? `, ${failed} failed` : ''}.`, failed ? 'error' : 'ok');
    } catch (e) {
      ui.sending = false;
      ui.error = e.message;
      ctx.rerender();
    }
  }

  async function draft(d) {
    const st = (ui.drafts[d] ??= {});
    st.busy = true;
    st.error = null;
    ctx.rerender();
    try {
      const o = await ctx.api.outreach(a.id, d);
      st.busy = false;
      st.outreach = o;
      st.open = true;
    } catch (e) {
      st.busy = false;
      st.error = e.message;
    }
    ctx.rerender();
  }

  async function copy(text, pre) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Draft copied.', 'ok');
    } catch {
      const r = document.createRange();
      r.selectNodeContents(pre);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      toast('Could not copy automatically. The text is selected: press Ctrl/Cmd+C.', 'error');
    }
  }

  function draftPanel(st) {
    const o = st.outreach;
    const pre = h('pre', { class: 'invite-draft-body' }, o.body);
    return h(
      'div',
      { class: 'invite-draft-panel' },
      h('div', { class: 'small muted' }, 'Draft for you to send yourself. Nothing is sent.'),
      h('div', {}, h('strong', {}, 'Subject: '), o.subject),
      pre,
      h('button', { onclick: () => copy(`Subject: ${o.subject}\n\n${o.body}`, pre) }, 'Copy'),
    );
  }

  const sendBtn = h(
    'button',
    { class: 'primary', disabled: !selected.length || ui.sending, onclick: send },
    ui.sending ? (demo ? 'Creating…' : 'Sending…') : `${demo ? 'Create test invitations' : 'Send CREEM invitations'}${selected.length ? ` (${selected.length})` : ''}`,
  );

  root.append(
    sectionHead('6 · Invite', 'Invite partners', demo ? 'Create test invitations for the sources you picked in the table above. Nothing is sent.' : 'Invite the sources you picked in the table above to your CREEM affiliate program.', sendBtn),
    h(
      'p',
      { class: 'note invite-note' },
      'The commission shown is advice only: CREEM sets the real program rate. Partners disclose that they earn commissions. ' +
        (demo
          ? 'In this demo nothing is sent: the invitations are created in the app only, and no real contact is mailed.'
          : 'In this demo, invitations go to an inbox of ours, never to the real contacts.'),
    ),
  );

  if (ui.error) root.append(errorBox('Could not send invitations', ui.error));

  if (!selected.length) {
    root.append(empty('No sources selected', 'Tick sources in the table above to invite them.'));
  } else {
    root.append(
      h(
        'table',
        { class: 'invite-table' },
        h('thead', {}, h('tr', {}, ...['Source', 'Offer', 'Real contact (shown, not mailed)', 'Status', 'Message'].map((t) => h('th', {}, t)))),
        h(
          'tbody',
          {},
          ...selected.map((d) => {
            const s = bySource.get(d);
            const sig = s?.metrics.partnerSignals;
            const contact = sig?.contactEmail || sig?.contactUrl;
            const inv = invites.find((i) => i.domain === d);
            const st = ui.drafts[d] ?? {};
            const draftCell = h(
              'td',
              {},
              h(
                'button',
                { disabled: !!st.busy, onclick: () => (st.outreach ? ((st.open = !st.open), ctx.rerender()) : draft(d)) },
                st.busy ? 'Drafting…' : st.outreach ? (st.open ? 'Hide draft' : 'Show draft') : 'Draft message',
              ),
              st.outreach ? h('button', { disabled: !!st.busy, onclick: () => draft(d) }, 'Redo') : null,
              st.error ? h('div', { class: 'invite-error small' }, `Draft failed: ${st.error}`) : null,
            );
            const main = h(
              'tr',
              {},
              h('td', {}, h('strong', {}, d), sig?.ownerName ? h('div', { class: 'muted small' }, sig.ownerName) : null),
              h(
                'td',
                {},
                s?.offer
                  ? [badge(s.offer.tier, s.offer.tier), ' ', `${s.offer.commissionPct} % suggested`]
                  : h('span', { class: 'muted' }, 'no offer'),
              ),
              h('td', {}, contact ? h('span', { class: 'mono small' }, contact) : h('span', { class: 'muted' }, 'none found')),
              h('td', {}, inv ? badge(inv.status, inv.status) : h('span', { class: 'muted' }, 'not invited')),
              draftCell,
            );
            return st.outreach && st.open
              ? [main, h('tr', { class: 'draft-row' }, h('td', { colspan: 5 }, draftPanel(st)))]
              : main;
          }),
        ),
      ),
    );
  }

  if (invites.length) {
    const showDemo = demo || invites.some(isDemo);
    root.append(
      h('h3', { class: 'invite-sent-title' }, showDemo ? 'Test invitations (nothing sent)' : 'Invitations in CREEM'),
      ...(showDemo ? [demoBanner()] : []),
      h(
        'div',
        { class: 'invite-list' },
        ...invites.map((i) => {
          const sig = bySource.get(i.domain)?.metrics.partnerSignals;
          const real = sig?.contactEmail || sig?.contactUrl;
          return h(
            'div',
            { class: 'card invite-card' },
            h('div', { class: 'row' }, h('strong', {}, i.domain), badge(i.status, i.status), isDemo(i) || i.mode === 'test' ? dataBadge(i) : badge('live')),
            !showDemo && !isDemo(i) && i.sentTo ? h('div', { class: 'small' }, 'Mailed to: ', h('span', { class: 'mono' }, i.sentTo)) : null,
            real ? h('div', { class: 'small muted' }, 'Real contact: ', h('span', { class: 'mono' }, real), ' (shown, not mailed)') : null,
            i.error ? h('div', { class: 'invite-error small' }, i.error) : null,
          );
        }),
      ),
    );
  }
}
