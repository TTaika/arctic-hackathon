// Real-API demo: prints the outreach draft for one source of a stored analysis, then a CREEM
// test-mode checkout URL for our own subscription. Hits the network; never run in tests.
// Usage: npx tsx src/creem/scripts/outreach-demo.ts [analysisId] [domain]
//   analysisId: defaults to the newest analysis in data/analyses/index.json
//   domain:     defaults to the top-ranked source with an offer (else the top source)
import '../../../shared/env.ts';
import { pathToFileURL } from 'node:url';
import { readJson } from '../../../shared/cache.ts';
import { env } from '../../../shared/env.ts';
import { llmConfigured } from '../../../shared/llm.ts';
import type { Analysis } from '../../../shared/types.ts';
import { createSubscriptionCheckout, draftOutreach } from '../index.ts';

export async function main(argv: string[]): Promise<number> {
  const id = argv[0]?.trim() || readJson<string[]>('analyses/index.json')?.at(-1);
  if (!id) {
    console.error('No stored analysis. Run one in the app first, or pass an analysis id.');
    return 1;
  }
  const analysis = readJson<Analysis>(`analyses/${id}.json`);
  if (!analysis?.profile || !analysis.ranking?.sources.length) {
    console.error(`Analysis ${id} has no profile or no ranked sources yet.`);
    return 1;
  }
  const sources = analysis.ranking.sources;
  const wanted = argv[1]?.trim().toLowerCase();
  const source = wanted
    ? sources.find((s) => s.domain.toLowerCase() === wanted)
    : (sources.find((s) => s.offer) ?? sources[0]);
  if (!source) {
    console.error(`Analysis ${id} has no source ${wanted}.`);
    return 1;
  }

  console.log(`Analysis ${id}, source ${source.domain} (${llmConfigured() ? 'LLM draft' : 'template, no LLM key'})\n`);
  const draft = await draftOutreach(analysis.profile, source);
  console.log(`Subject: ${draft.subject}\n\n${draft.body}\n`);

  if (!env('CREEM_API_KEY')) {
    console.error('CREEM_API_KEY is not set: skipping the subscription checkout. See src/creem/README.md, step 1.');
    return 1;
  }
  const checkout = await createSubscriptionCheckout();
  console.log(`Subscription checkout (${checkout.mode} mode): ${checkout.checkoutUrl}`);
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
