// One way to turn a URL into a source identity, used by every part.

// Hosts where each subdomain or first path segment is a different publisher.
const SUBDOMAIN_HOSTS = ['substack.com', 'medium.com', 'github.io', 'wordpress.com', 'blogspot.com', 'hashnode.dev', 'beehiiv.com', 'ghost.io'];
const PATH_HOSTS = ['medium.com', 'dev.to', 'github.com', 'youtube.com', 'reddit.com', 'x.com', 'twitter.com', 'linkedin.com'];
const TWO_PART_TLDS = ['co.uk', 'com.au', 'co.nz', 'co.jp', 'com.br', 'co.in', 'org.uk', 'ac.uk', 'com.sg', 'co.za'];

/**
 * The source a URL belongs to: the registrable domain, lowercase, without "www.".
 * Publisher platforms keep the publisher: "jane.substack.com", "medium.com/@jane",
 * "reddit.com/r/saas", "github.com/acme".
 * Returns '' for something that is not a URL.
 */
export function domainOf(url: string): string {
  let u: URL;
  try {
    u = new URL(url.includes('://') ? url : `https://${url}`);
  } catch {
    return '';
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const root = registrable(host);

  if (PATH_HOSTS.includes(root) && host === root) {
    const seg = u.pathname.split('/').filter(Boolean);
    if (root === 'reddit.com' && seg[0] === 'r' && seg[1]) return `reddit.com/r/${seg[1].toLowerCase()}`;
    if (root === 'youtube.com' && seg[0]?.startsWith('@')) return `youtube.com/${seg[0].toLowerCase()}`;
    if (root === 'medium.com' && seg[0] && seg[0] !== 'tag') return `medium.com/${seg[0].toLowerCase()}`;
    if ((root === 'dev.to' || root === 'github.com' || root === 'x.com' || root === 'twitter.com') && seg[0]) {
      return `${root}/${seg[0].toLowerCase()}`;
    }
    if (root === 'linkedin.com' && (seg[0] === 'in' || seg[0] === 'company') && seg[1]) {
      return `linkedin.com/${seg[0]}/${seg[1].toLowerCase()}`;
    }
    return root;
  }
  if (SUBDOMAIN_HOSTS.includes(root) && host !== root) return host;
  return root;
}

/** "docs.plausible.io" -> "plausible.io". */
export function registrable(host: string): string {
  const parts = host.toLowerCase().replace(/^www\./, '').split('.');
  if (parts.length <= 2) return parts.join('.');
  const lastTwo = parts.slice(-2).join('.');
  if (TWO_PART_TLDS.includes(lastTwo)) return parts.slice(-3).join('.');
  return lastTwo;
}

/** True when `domain` is `owner` or a subdomain of it. */
export function sameSite(domain: string, owner: string): boolean {
  const d = domain.split('/')[0];
  const o = owner.split('/')[0];
  return d === o || d.endsWith(`.${o}`) || registrable(d) === registrable(o);
}
