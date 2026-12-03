// Prints a CREEM test-mode checkout URL for the demo product, carrying an affiliate's code.
// Pay it with test card 4111 1111 1111 1111 to create a real test sale. Hits the network.
// Usage: npx tsx src/creem/scripts/checkout.ts <affiliateCode>
import '../../../shared/env.ts';
import { pathToFileURL } from 'node:url';
import { env } from '../../../shared/env.ts';
import { createTestCheckout } from '../index.ts';

export async function main(argv: string[]): Promise<number> {
  const code = argv[0]?.trim();
  if (!code) {
    console.error('Usage: npx tsx src/creem/scripts/checkout.ts <affiliateCode>');
    console.error('The affiliate code is the referralCode that invite-demo.ts prints under getSales.');
    return 1;
  }
  if (!env('CREEM_API_KEY')) {
    console.error('Missing CREEM_API_KEY in .env. See src/creem/README.md, step 1.');
    return 1;
  }

  const { checkoutUrl, mode } = await createTestCheckout(code);
  console.log(`Checkout (${mode} mode) for affiliate ${code}:`);
  console.log(checkoutUrl);
  if (mode === 'test') console.log('Pay with card 4111 1111 1111 1111, any future expiry, any CVC.');
  return 0;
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
