// Top-bar status chips: Keenable key / Time Machine, LLM, CREEM mode, invite inbox. From GET /api/health.
// Rendered into #health in the top bar on every re-render. Fetch once, keep the result in ctx.ui.health.
import { h, badge } from '../ui.js';
import { mockMode } from '../api.js';

const chip = (label, text, kind, title) =>
  h('span', { class: 'health-chip', title }, label ? h('span', { class: 'health-label' }, label) : null, badge(text, kind));

/** @param {HTMLElement} root @param {any} ctx */
export function render(root, ctx) {
  const st = (ctx.ui.health ??= {});
  if (!st.started) {
    st.started = true;
    Promise.resolve()
      .then(() => ctx.api.health())
      .then((data) => (st.data = data))
      .catch((e) => (st.error = e?.message || String(e)))
      .finally(() => ctx.rerender());
  }
  root.replaceChildren();
  if (!st.data && !st.error) return;
  if (st.error || !st.data) {
    root.append(mockMode ? chip('', 'mock', '', 'Mock data, no server status') : chip('', 'server unreachable', 'bad', st.error));
    return;
  }
  const d = st.data;
  const tm = d.keenable?.timeMachine;
  const creem = d.creem || {};
  root.append(
    chip('Keenable', d.keenable?.key ? 'key ok' : 'key missing', d.keenable?.key ? 'ok' : 'bad'),
    chip(
      'Time Machine',
      tm === true ? 'on' : tm === false ? 'fallback' : 'untested',
      tm === true ? 'ok' : tm === false ? 'warn' : '',
      tm === false ? 'Not available for this key: dated searches use published_before' : tm == null ? 'Not checked yet: no dated search has run' : '',
    ),
    chip('LLM', d.llm ? 'configured' : 'missing', d.llm ? 'ok' : 'bad'),
    chip(
      'CREEM',
      creem.configured ? (creem.mode === 'test' ? 'test mode' : creem.mode || 'on') : 'not configured',
      creem.configured ? (creem.mode === 'test' ? 'test' : 'ok') : 'warn',
      creem.error,
    ),
    chip('Invite inbox', d.inviteInbox ? 'set' : 'not set', d.inviteInbox ? 'ok' : 'warn'),
  );
  if (mockMode) root.append(chip('', 'mock', '', 'Mock data'));
}
