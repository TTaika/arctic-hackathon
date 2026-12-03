// Loads .env from the working directory or the nearest parent that has one.
// A worktree under .claude/worktrees/<name> finds the repo-root .env this way.
// Import this module first in every entry file: `import '../shared/env.ts'`.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

let dir = process.cwd();
for (let i = 0; i < 8; i++) {
  const file = join(dir, '.env');
  if (existsSync(file)) {
    process.loadEnvFile(file);
    break;
  }
  const parent = dirname(dir);
  if (parent === dir) break;
  dir = parent;
}

export function env(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() ? v.trim() : undefined;
}

export function requireEnv(name: string): string {
  const v = env(name);
  if (!v) throw new Error(`${name} is not set. Add it to .env (see .env.example).`);
  return v;
}
