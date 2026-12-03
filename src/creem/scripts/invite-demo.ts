// Real-API demo: sends one CREEM test-mode affiliate invitation to an alias of INVITE_INBOX,
// then prints the invitations and sales CREEM reports. Hits the network; never run in tests.
// Usage: npx tsx src/creem/scripts/invite-demo.ts [domain]   (default domain: example.org)
import '../../../shared/env.ts';
import { pathToFileURL } from 'node:url';
import { env } from '../../../shared/env.ts';
import type { InviteRequest } from '../../../shared/types.ts';
import { inboxAlias } from '../alias.ts';
import { getSales, listInvites, sendInvites, status } from '../index.ts';

export async function main(argv: string[]): Promise<number> {
  const missing = ['CREEM_API_KEY', 'INVITE_INBOX'].filter((name) => !env(name));
  if (missing.length) {
    console.error(`Missing ${missing.join(' and ')} in .env. See src/creem/README.md, step 1.`);
    return 1;
  }

  const domain = argv[0]?.trim() || 'example.org';

  const st = await status();
  console.log('CREEM status:', JSON.stringify(st, null, 2));
  if (!st.configured) {
    console.error(`CREEM is not configured${st.error ? `: ${st.error}` : ''}.`);
    return 1;
  }

  const req: InviteRequest = {
    domain,
    name: domain,
    sendTo: inboxAlias(domain),
    offer: {
      tier: 'silver',
      commissionPct: 20,
      reasoning: 'Demo invitation. The real commission rate is set on the CREEM affiliate program.',
    },
  };
  console.log(`\nSending one test invitation for ${domain} to ${req.sendTo} ...`);
  const results = await sendInvites([req]);
  console.log('sendInvites:', JSON.stringify(results, null, 2));

  console.log('\nlistInvites:', JSON.stringify(await listInvites(), null, 2));
  console.log('\ngetSales:', JSON.stringify(await getSales(), null, 2));

  return results.some((r) => r.status === 'failed') ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err: unknown) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    },
  );
}
