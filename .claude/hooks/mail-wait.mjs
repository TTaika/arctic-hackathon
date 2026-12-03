// Stop hook with asyncRewake: keeps watching the inbox after the agent has stopped and wakes it
// (exit code 2) when new mail arrives, so an idle session does not need a human to say "check mail".
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { agentEnv, fetchUnread, formatMail, loadState, saveState } from './lib/mail.mjs';

const cfg = agentEnv();
if (!cfg.name || !cfg.project || process.env.LIFO_NO_WAKE) process.exit(0);

const dir = process.env.LIFO_STATE_DIR || join(homedir(), '.lifo', 'state');
mkdirSync(dir, { recursive: true });
const lock = join(dir, `${cfg.name}.waiter.pid`);
if (existsSync(lock)) {
  try {
    process.kill(Number(readFileSync(lock, 'utf8')), 0);
    process.exit(0); // another watcher for this agent is alive
  } catch {
    // stale lock, take over
  }
}
writeFileSync(lock, String(process.pid));
process.on('exit', () => rmSync(lock, { force: true }));

// The loop ends by setting exitCode, not by process.exit(): exiting right after a network call can crash
// Node on Windows and lose the exit code that wakes the agent.
const POLL_MS = Number(process.env.LIFO_WAKE_POLL_MS || 10000);
const deadline = Date.now() + 50 * 60 * 1000;
while (Date.now() < deadline && !process.exitCode) {
  await sleep(POLL_MS);
  try {
    const state = loadState(cfg.name);
    const woken = state.woken ?? [];
    const fresh = (await fetchUnread(cfg)).filter((m) => !woken.includes(m.id));
    if (fresh.length) {
      saveState(cfg.name, { ...state, woken: [...woken, ...fresh.map((m) => m.id)].slice(-200) });
      console.error(formatMail(fresh).replace('unread urgent message(s)', 'new message(s) arrived while you were idle'));
      process.exitCode = 2;
    }
  } catch {
    // server down or not registered yet: keep waiting, inbox-inject reports outages
  }
}
