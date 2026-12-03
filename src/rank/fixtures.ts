// Real recorded simulations for tests and offline development of the ranking sector.
// Regenerate with: npx tsx src/rank/scripts/make-fixture.ts
import { readFileSync } from 'node:fs';
import type { Simulation } from '../../shared/types.ts';

const PLAUSIBLE = new URL('./fixtures/plausible.json', import.meta.url);

/** Plausible Analytics: 16 queries x 8 monthly dates, real Keenable results. Fresh copy each call. */
export function loadPlausibleFixture(): Simulation {
  return JSON.parse(readFileSync(PLAUSIBLE, 'utf8')) as Simulation;
}
