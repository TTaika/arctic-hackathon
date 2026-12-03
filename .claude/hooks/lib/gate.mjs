import { decide } from './ownership.mjs';

// Repo-relative source files named in check output: tsc ("src/a.ts(3,4): error"), node:test locations
// ("/abs/repo/src/a.test.ts:3:1" or file:///...), stack frames.
export function failingFiles(output, root) {
  const norm = (p) => p.replaceAll('\\', '/');
  const base = norm(root).replace(/\/+$/, '') + '/';
  // Cut this checkout's own path first, so its files become repo-relative even if the path has spaces.
  const text = norm(output).replaceAll(`file://${base}`, '').replaceAll(`file:///${base}`, '').replaceAll(base, '');
  const found = new Set();
  for (const m of text.matchAll(/(?:^|[\s'"(])((?:[A-Za-z]:)?[\w.@\/-]*?[\w.@-]+\.(?:ts|tsx|mts|cts|js|mjs|cjs))(?=[(:'"\s]|$)/gm)) {
    const p = m[1];
    if (/^(\/|[A-Za-z]:\/|file:)/.test(p)) continue; // absolute: outside this checkout
    if (p.startsWith('node_modules/') || p.startsWith('node:') || p.startsWith('../')) continue;
    found.add(p);
  }
  return [...found];
}

// True when every failing file belongs to someone else: another sector for a worker or manager; a sector
// for the leader (whose area is everything no sector owns). Then this agent is not the one to fix it.
export function failuresAreOthers(files, { role, name, manager = '', map }) {
  if (!files.length || !map) return false;
  if (role === 'leader') {
    const sectors = Object.values(map.owners ?? {}).flat();
    return files.every((f) => sectors.some((prefix) => f.startsWith(prefix)));
  }
  if (role !== 'worker' && role !== 'manager') return false;
  return files.every((f) => !decide({ role, name, manager, relPath: f, map }).allow);
}

export function stopDecision({ blockers, check, fails, stuckAfter = 5, othersOnly = false }) {
  if (blockers.length) {
    const list = blockers.map((m) => `- id ${m.id} from ${m.from}: ${m.subject}`).join('\n');
    return {
      block: true,
      fails,
      reason: `You have unread [blocker] mail. Handle each one and call acknowledge_message before stopping.\n${list}`,
    };
  }
  if (!check || check.ok) return { block: false, fails: 0 };
  // Red only in other agents' areas (typically mid contract change): not this agent's to fix, so it may stop.
  if (othersOnly) return { block: false, fails: 0, othersFailing: true };
  const n = fails + 1;
  if (n >= stuckAfter) return { block: false, fails: 0, stuck: true };
  const tail = check.output.trim().split('\n').slice(-40).join('\n');
  return {
    block: true,
    fails: n,
    reason: `The check command (npm run check) failed (${n}/${stuckAfter}). Fix it before stopping.\n${tail}`,
  };
}
