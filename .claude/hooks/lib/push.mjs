import { spawnSync } from 'node:child_process';

// A worker's or manager's commits are invisible to other machines until they are on the remote. Only the
// agent's own agent/<name> branch is ever pushed from a hook; main stays with the leader.
// A worker with a manager is merged by that manager on the same machine, so its branch stays local: that
// keeps the remote free of per-worker branches and lets the worker rebase safely.
export function shouldPush({ role, manager = '', branch, hasOrigin, unpushed, disabled }) {
  if (role === 'worker' && manager) return false;
  return !disabled && (role === 'worker' || role === 'manager') && hasOrigin && /^agent\//.test(branch) && unpushed > 0;
}

export function pushBranch(cwd, { role, manager = '', disabled = Boolean(process.env.LIFO_NO_PUSH) }) {
  const git = (...args) => spawnSync('git', args, { cwd, encoding: 'utf8', timeout: 60000 });
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD').stdout.trim();
  const hasOrigin = git('remote').stdout.split('\n').includes('origin');
  const unpushed = hasOrigin ? Number(git('rev-list', '--count', 'HEAD', '--not', '--remotes=origin').stdout) : 0;
  if (!shouldPush({ role, manager, branch, hasOrigin, unpushed, disabled })) return { pushed: false };
  const r = git('push', '-u', 'origin', 'HEAD');
  return r.status === 0
    ? { pushed: true, branch }
    : { pushed: false, branch, error: (r.stderr || r.error?.message || 'git push failed').trim().slice(0, 300) };
}
