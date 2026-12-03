// Creates (or reuses) one real Keenable search monitor and reads it back. No LLM call:
// the topic comes from the fixture category and queries in run.ts.
// Usage (the leader runs real scripts):
//   npx tsx src/sim/scripts/monitor.ts --name Plausible --url https://plausible.io
import '../../../shared/env.ts';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { domainOf } from '../../../shared/domains.ts';
import type { ProductProfile } from '../../../shared/types.ts';
import { monitorResults, watchCategory } from '../monitors.ts';
import { FIXTURE_PROFILE, FIXTURE_QUERIES } from './run.ts';

async function main(): Promise<void> {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: { name: { type: 'string' }, url: { type: 'string' } },
  });
  if (!values.name || !values.url) throw new Error('Pass --name and --url');
  const domain = domainOf(values.url);
  if (!domain) throw new Error(`--url is not a URL: ${values.url}`);

  // The fixture category and queries, under the given product's name and domain.
  const profile: ProductProfile = { ...FIXTURE_PROFILE, name: values.name, domain };

  const { id, topic } = await watchCategory(profile, FIXTURE_QUERIES);
  console.log(`Monitor id: ${id}`);
  console.log(`Topic: ${topic}`);

  const pages = await monitorResults(id);
  console.log(`Results: ${pages.length}${pages.length ? '' : ' (normal for a new monitor: it only matches pages published after creation)'}`);
  for (const p of pages.slice(0, 10)) console.log(`  ${p.foundAt ?? '(no time)'}  ${p.domain}  ${p.title || p.url}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
