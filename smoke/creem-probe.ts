// Manual probe of the CREEM sector against the real test-mode API. Sends no invitation.
// Run: npx tsx smoke/creem-probe.ts
import '../shared/env.ts';
import * as creem from '../src/creem/index.ts';

console.log('status', JSON.stringify(await creem.status()));
try {
  const invites = await creem.listInvites();
  console.log(`invites: ${invites.length}`, JSON.stringify(invites.slice(0, 5)));
} catch (e) {
  console.log('listInvites failed:', (e as Error).message);
}
try {
  const sales = await creem.getSales();
  console.log(`affiliates: ${sales.length}`, JSON.stringify(sales.slice(0, 5)));
} catch (e) {
  console.log('getSales failed:', (e as Error).message);
}
