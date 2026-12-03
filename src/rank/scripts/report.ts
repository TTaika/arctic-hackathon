// Ranks a Simulation and writes the full RankingResult plus a readable top-10 report.
// Run: node --import tsx src/rank/scripts/report.ts [simulation.json | analysis.json]
// Without an argument it uses the recorded Plausible fixture.
import '../../../shared/env.ts';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Simulation } from '../../../shared/types.ts';
import { loadPlausibleFixture } from '../fixtures.ts';
import { rankSources } from '../index.ts';
import { formatReport } from '../report-md.ts';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'reports');

async function main(): Promise<void> {
  const path = process.argv[2];
  // Accepts a Simulation or an Analysis (which carries its Simulation in `.simulation`).
  const raw = path ? (JSON.parse(readFileSync(path, 'utf8')) as Simulation | { simulation: Simulation }) : undefined;
  const sim: Simulation = !raw ? loadPlausibleFixture() : 'simulation' in raw ? raw.simulation : raw;
  const ranking = await rankSources(sim, {
    onProgress: (p) => process.stderr.write(`[${p.done}/${p.total}] ${p.label}\n`),
  });
  const md = formatReport(sim, ranking);
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, 'plausible-ranking.json'), JSON.stringify(ranking, null, 2) + '\n');
  writeFileSync(join(OUT_DIR, 'plausible-top10.md'), md);
  process.stdout.write(md);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
