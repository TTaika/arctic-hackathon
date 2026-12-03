import { describe, expect, it } from 'vitest';
import { loadPlausibleFixture } from './fixtures.ts';

describe('loadPlausibleFixture', () => {
  it('loads a consistent simulation', () => {
    const sim = loadPlausibleFixture();
    expect(sim.profile.domain).toBe('plausible.io');
    expect(sim.dates).toEqual([...sim.dates].sort());
    expect(sim.runs.length).toBe(sim.queries.length * sim.dates.length);
    expect(sim.stats.planned).toBe(sim.runs.length);
    const intents = new Set(sim.queries.map((q) => q.intent));
    expect(intents.size).toBe(7);
  });
});
