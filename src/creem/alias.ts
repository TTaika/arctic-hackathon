// Plus-addresses of INVITE_INBOX. Demo invitations go only to these, never to a source's real contact.
// `team@x.com` + `example.org` → `team+example-org@x.com`. The slug is lossy (dots become dashes),
// so the way back from an address to a domain is the map that sendInvites stores, not this file.
import { env } from '../../shared/env.ts';

function splitAddress(addr: string): { local: string; host: string } | undefined {
  const at = addr.trim().lastIndexOf('@');
  if (at <= 0 || at === addr.trim().length - 1) return undefined;
  const a = addr.trim();
  return { local: a.slice(0, at), host: a.slice(at + 1).toLowerCase() };
}

function slugOf(domain: string): string {
  return domain.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** The INVITE_INBOX alias for a source domain. Throws if no inbox is set or the domain has no letters or digits. */
export function inboxAlias(domain: string, inbox = env('INVITE_INBOX')): string {
  if (!inbox) throw new Error('INVITE_INBOX is not set. Invitations go only to an inbox of ours.');
  const parts = splitAddress(inbox);
  if (!parts) throw new Error(`INVITE_INBOX is not an email address: ${inbox}`);
  const slug = slugOf(domain);
  if (!slug) throw new Error(`cannot build an inbox alias for domain "${domain}"`);
  return `${parts.local.split('+')[0]}+${slug}@${parts.host}`;
}

/** True only for a plus-address of INVITE_INBOX (`local+tag@host`). The bare inbox does not count. */
export function isInboxAlias(addr: string, inbox = env('INVITE_INBOX')): boolean {
  if (!inbox || !addr) return false;
  const want = splitAddress(inbox);
  const got = splitAddress(addr);
  if (!want || !got) return false;
  if (got.host !== want.host) return false;
  const base = want.local.split('+')[0].toLowerCase();
  const plus = got.local.indexOf('+');
  if (plus < 0) return false;
  const tag = got.local.slice(plus + 1);
  return got.local.slice(0, plus).toLowerCase() === base && /^[a-z0-9-]+$/i.test(tag);
}
