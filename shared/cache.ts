// A small disk cache and a concurrency limiter, shared by the API clients.
// The cache makes reruns free and keeps the demo fast. It lives in data/cache (gitignored).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repo root (or worktree root): the folder that holds shared/. */
export const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
export const DATA_DIR = process.env.DATA_DIR || join(ROOT, 'data');

export function readJson<T>(file: string): T | undefined {
  const path = join(DATA_DIR, file);
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return undefined;
  }
}

export function writeJson(file: string, value: unknown): void {
  const path = join(DATA_DIR, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 1));
}

/** Returns the cached value for (namespace, key), or computes, stores and returns it. Set NO_CACHE=1 to bypass. */
export async function cached<T>(namespace: string, key: unknown, compute: () => Promise<T>): Promise<T> {
  const hash = createHash('sha256').update(JSON.stringify(key)).digest('hex').slice(0, 24);
  const file = join('cache', namespace, `${hash}.json`);
  if (!process.env.NO_CACHE) {
    const hit = readJson<{ value: T }>(file);
    if (hit) return hit.value;
  }
  const value = await compute();
  writeJson(file, { key, value });
  return value;
}

/** Runs at most `concurrency` tasks at once and starts at most `perSecond` per second. */
export function limiter(concurrency: number, perSecond = Infinity) {
  let active = 0;
  let nextStart = 0;
  const queue: (() => void)[] = [];
  const gap = perSecond === Infinity ? 0 : 1000 / perSecond;

  const pump = () => {
    while (active < concurrency && queue.length) {
      active++;
      queue.shift()!();
    }
  };

  return async function run<T>(task: () => Promise<T>): Promise<T> {
    await new Promise<void>((resolve) => {
      queue.push(resolve);
      pump();
    });
    try {
      if (gap) {
        const now = Date.now();
        const at = Math.max(now, nextStart);
        nextStart = at + gap;
        if (at > now) await new Promise((r) => setTimeout(r, at - now));
      }
      return await task();
    } finally {
      active--;
      pump();
    }
  };
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
