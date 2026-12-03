import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { failingFiles, failuresAreOthers, stopDecision } from './lib/gate.mjs';
import { agentEnv, fetchUnread, loadState, saveState, serverUp, withTags } from './lib/mail.mjs';
import { notifyHuman } from './lib/notify.mjs';
import { pushBranch } from './lib/push.mjs';

const input = JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, '') || '{}');
const cfg = agentEnv();
const cwd = input.cwd || process.cwd();
const stateName = cfg.name || 'human';
const state = loadState(stateName);

let blockers = [];
if (cfg.name && cfg.project && (await serverUp(cfg))) {
  try {
    blockers = withTags(await fetchUnread(cfg), ['[blocker]']);
  } catch {
    // Inbox errors are reported by inbox-inject; they must not trap the agent here.
  }
}

let check = null;
if (!blockers.length && existsSync(join(cwd, 'package.json'))) {
  const r = spawnSync('npm run check', { cwd, shell: true, encoding: 'utf8', timeout: 240000 });
  check = { ok: r.status === 0, output: `${r.stdout ?? ''}\n${r.stderr ?? ''}` };
}

let othersOnly = false;
if (check && !check.ok) {
  try {
    const map = JSON.parse(readFileSync(join(cwd, 'ownership.json'), 'utf8'));
    othersOnly = failuresAreOthers(failingFiles(check.output, cwd), { ...cfg, map });
  } catch {
    // no ownership map: the plain rule applies
  }
}
const d = stopDecision({ blockers, check, fails: state.checkFails, othersOnly });
saveState(stateName, { ...state, checkFails: d.fails });
if (d.stuck) notifyHuman(cfg.name, 'STUCK: npm run check failed 5 times in a row. Agent released.');
// exitCode, not process.exit(): exiting right after a network call can crash Node on Windows.
if (d.block) {
  console.error(d.reason);
  process.exitCode = 2;
} else {
  // The agent is allowed to stop: make its commits reachable for the leader on another machine.
  const push = pushBranch(cwd, cfg);
  if (push.error) notifyHuman(cfg.name, `git push of ${push.branch} failed: ${push.error}`);
}
