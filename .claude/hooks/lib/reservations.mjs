import { callTool, readResource } from './mail.mjs';

const slash = (p) => p.replaceAll('\\', '/').replace(/^\.\//, '');

// Reservation patterns are a file, a folder, or a glob (`*` within a segment, `**` across segments).
export function matches(pattern, path) {
  const pat = slash(pattern).replace(/\/$/, '');
  const p = slash(path);
  if (!/[*?]/.test(pat)) return p === pat || p.startsWith(`${pat}/`);
  const source = pat
    .replace(/[.+^${}()|[\]]/g, '\\$&')
    .replace(/\*\*\/?/g, '\u0000')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '[^/]')
    .replaceAll('\u0000', '.*');
  return new RegExp(`^${source}$`).test(p);
}

export function heldByOthers(paths, reservations, me) {
  const hits = [];
  for (const path of paths) {
    const r = reservations.find((x) => x.exclusive !== false && x.agent !== me && matches(x.path, path));
    if (r) hits.push({ path: slash(path), agent: r.agent, pattern: r.path });
  }
  return hits;
}

export async function fetchReservations(cfg, fetchImpl = fetch, now = Date.now()) {
  const { slug } = await callTool(cfg, 'ensure_project', { human_key: cfg.project }, fetchImpl);
  const list = await readResource(cfg, `resource://file_reservations/${slug}?active_only=true`, fetchImpl);
  return (Array.isArray(list) ? list : [])
    .filter((r) => !r.released_ts && !(Date.parse(r.expires_ts) <= now))
    .map((r) => ({ agent: r.agent, path: r.path_pattern, exclusive: r.exclusive }));
}

// True for a Bash command that creates a commit; `all` when it also stages tracked changes (-a).
export function commitIntent(command) {
  const m = /\bgit\b[^|;&]*?\bcommit\b([^|;&]*)/.exec(command ?? '');
  if (!m) return null;
  return { all: /(^|\s)(-[a-zA-Z]*a[a-zA-Z]*|--all)(\s|$)/.test(m[1]) };
}
