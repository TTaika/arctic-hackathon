import { readFileSync } from 'node:fs';
import {
  DOWN_TEXT, URGENT_TAGS, agentEnv, fetchUnread, formatMail, loadState, saveState, serverUp, withTags,
} from './lib/mail.mjs';

const input = JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, '') || '{}');
const cfg = agentEnv();
if (!cfg.name || !cfg.project) process.exit(0);

const state = loadState(cfg.name);
const now = Date.now();
// PostToolUse fires on every tool call; one inbox read per 20 s is enough.
if (input.hook_event_name === 'PostToolUse' && now - state.lastCheck < 20000) process.exit(0);
state.lastCheck = now;

let context = '';
if (!(await serverUp(cfg))) {
  if (!state.downNotified) context = DOWN_TEXT;
  state.downNotified = true;
} else {
  state.downNotified = false;
  try {
    const fresh = withTags(await fetchUnread(cfg), URGENT_TAGS).filter((m) => !state.seen.includes(m.id));
    if (fresh.length) {
      context = formatMail(fresh);
      state.seen.push(...fresh.map((m) => m.id));
    }
  } catch (e) {
    // Before the first macro_start_session the project or agent does not exist yet; that is not a failure.
    if (!/not found/i.test(String(e.message))) {
      context = `Agent Mail inbox check failed: ${String(e.message).slice(0, 200)}. Tell your human.`;
    }
  }
}
saveState(cfg.name, state);

if (context) {
  console.log(JSON.stringify({
    hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: context },
  }));
}
