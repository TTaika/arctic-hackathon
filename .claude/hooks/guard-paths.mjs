import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { agentEnv } from './lib/mail.mjs';
import { decide } from './lib/ownership.mjs';
import { commitIntent, fetchReservations, heldByOthers } from './lib/reservations.mjs';
import { waitIntent } from './lib/waiting.mjs';

const input = JSON.parse(readFileSync(0, 'utf8').replace(/^﻿/, '') || '{}');
const cfg = agentEnv();
const cwd = input.cwd || process.cwd();
const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

// Agent Mail's own pre-commit guard does not block inside git worktrees, so reservations are checked here.
async function reservedReason(paths, action) {
  if (!cfg.project || !paths.length) return null;
  let hits = [];
  try {
    hits = heldByOthers(paths, await fetchReservations(cfg), cfg.name);
  } catch {
    return null; // mail server down: inbox-inject reports it, edits must not stall
  }
  if (!hits.length) return null;
  const list = hits.map((h) => `${h.path} (reserved by ${h.agent})`).join(', ');
  return `Cannot ${action}: ${list}. Do not work around this. Message the holder with a file:line pointer, ` +
    'or wait until the reservation is released.';
}

async function denyReason() {
  const waiting = waitIntent(input.tool_name, input.tool_input);
  if (waiting) {
    return `This looks like ${waiting}. Do not wait for other agents inside a turn: finish what you can and end ` +
      'your turn. You are woken when new mail arrives or when your human prompts you.';
  }

  const file = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
  if (file) {
    const root = git('rev-parse', '--show-toplevel');
    const rel = relative(root, file);
    if (cfg.role === 'worker' || cfg.role === 'manager') {
      const map = JSON.parse(readFileSync(join(root, 'ownership.json'), 'utf8'));
      const verdict = decide({ role: cfg.role, name: cfg.name, manager: cfg.manager, relPath: rel, map });
      if (!verdict.allow) {
        return `${rel} is owned by ${verdict.owner}. Do not edit it and do not work around this ` +
          `with Bash. Send ${verdict.owner} a [question] or [contract-change] message with a file:line pointer.`;
      }
    }
    return rel.startsWith('..') ? null : reservedReason([rel], 'edit');
  }

  const intent = commitIntent(input.tool_input?.command);
  if (!intent) return null;
  const staged = git('diff', '--cached', '--name-only').split('\n');
  const tracked = intent.all ? git('diff', '--name-only').split('\n') : [];
  return reservedReason([...new Set([...staged, ...tracked])].filter(Boolean), 'commit');
}

// No process.exit() after a network call: on Windows it can crash Node and lose the decision.
const reason = cfg.name ? await denyReason() : null;
if (reason) {
  console.log(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
  }));
}
