// Section: 6 · Invite. Shows: CREEM invitations.
// Contract: see the header of ../app.js. Shapes: shared/types.ts.
import { h, sectionHead, empty, errorBox, badge, testBadge, toast } from '../ui.js';

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const a = ctx.analysis;
  root.replaceChildren();
  if (!a || !a.ranking) return;
  const ui = (ctx.ui.invite ??= { sending: false, error: null });
  const bySource = new Map(a.ranking.sources.map((s) => [s.domain, s]));
  const selected = [...ctx.selected];
  const invites = a.invites ?? [];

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
      toast(`${results.length - failed} invitation(s) sent${failed ? `, ${failed} failed` : ''}.`, failed ? 'error' : 'ok');
    } catch (e) {
      ui.sending = false;
      ui.error = e.message;
      ctx.rerender();
    }
  }

  const sendBtn = h(
    'button',
    { class: 'primary', disabled: !selected.length || ui.sending, onclick: send },
    ui.sending ? 'Sending…' : `Send CREEM invitations${selected.length ? ` (${selected.length})` : ''}`,
  );

  root.append(
    sectionHead('6 · Invite', 'Invite partners', 'Invite the sources you picked in the table above to your CREEM affiliate program.', sendBtn),
    h(
      'p',
      { class: 'note invite-note' },
      'The commission shown is advice only: CREEM sets the real program rate. Partners disclose that they earn commissions. In this demo, invitations go to an inbox of ours, never to the real contacts.',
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
        h('thead', {}, h('tr', {}, ...['Source', 'Offer', 'Real contact (shown, not mailed)', 'Status'].map((t) => h('th', {}, t)))),
        h(
          'tbody',
          {},
          ...selected.map((d) => {
            const s = bySource.get(d);
            const sig = s?.metrics.partnerSignals;
            const contact = sig?.contactEmail || sig?.contactUrl;
            const inv = invites.find((i) => i.domain === d);
            return h(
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
            );
          }),
        ),
      ),
    );
  }

  if (invites.length) {
    root.append(
      h('h3', { class: 'invite-sent-title' }, 'Invitations in CREEM'),
      h(
        'div',
        { class: 'invite-list' },
        ...invites.map((i) => {
          const sig = bySource.get(i.domain)?.metrics.partnerSignals;
          const real = sig?.contactEmail || sig?.contactUrl;
          return h(
            'div',
            { class: 'card invite-card' },
            h('div', { class: 'row' }, h('strong', {}, i.domain), badge(i.status, i.status), i.mode === 'test' ? testBadge() : badge('live')),
            h('div', { class: 'small' }, 'Mailed to: ', h('span', { class: 'mono' }, i.sentTo)),
            real ? h('div', { class: 'small muted' }, 'Real contact: ', h('span', { class: 'mono' }, real), ' (shown, not mailed)') : null,
            i.error ? h('div', { class: 'invite-error small' }, i.error) : null,
          );
        }),
      ),
    );
  }
}
