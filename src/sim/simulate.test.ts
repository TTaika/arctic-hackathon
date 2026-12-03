import { beforeEach, describe, expect, it, vi } from 'vitest';
import { search } from '../../shared/keenable.ts';
import type { ProductProfile, SearchHit, SimQuery } from '../../shared/types.ts';
import { runSimulation } from './simulate.ts';

vi.mock('../../shared/keenable.ts');
const mockSearch = vi.mocked(search);

const profile: ProductProfile = {
  name: 'Acme',
  domain: 'acme.test',
  oneLiner: 'x',
  category: 'widgets',
  audience: 'devs',
  useCases: [],
  competitors: [],
  ownedDomains: ['acme.test'],
};

function q(id: string, text: string): SimQuery {
  return { id, text, intent: 'need', topic: 't', persona: 'p', detail: 'short', namesProduct: false };
}

function hit(url: string): SearchHit {
  return { rank: 1, url, domain: new URL(url).hostname, title: '', snippet: '' };
}

const queries = [q('q01', 'alpha'), q('q02', 'beta')];
const dates = ['2026-12-03', '2026-10-01', '2026-11-01']; // deliberately unsorted

beforeEach(() => {
  mockSearch.mockReset();
});

describe('runSimulation', () => {
  it('passes asOf only for past dates and runs the last date live', async () => {
    mockSearch.mockImplementation(async (_q, o) => ({ method: o?.asOf ? 'time-machine' : 'live', hits: [hit('https://a.test/')] }));
    const sim = await runSimulation(profile, queries, { dates, maxResults: 7 });

    expect(sim.dates).toEqual(['2026-10-01', '2026-11-01', '2026-12-03']);
    expect(mockSearch).toHaveBeenCalledTimes(6);
    for (const [, o] of mockSearch.mock.calls) expect(o?.maxResults).toBe(7);
    const asOfs = mockSearch.mock.calls.map(([, o]) => o?.asOf);
    expect(asOfs.filter((a) => a === undefined)).toHaveLength(2);
    expect(asOfs).not.toContain('2026-12-03');
    expect(sim.runs.filter((r) => r.asOf === '2026-12-03').every((r) => r.method === 'live')).toBe(true);
    expect(sim.notes).toEqual([]);
  });

  it('returns runs by query then date regardless of completion order', async () => {
    mockSearch.mockImplementation(async (text, o) => {
      // q01's searches finish last, the earliest date slowest.
      const delay = (text === 'alpha' ? 30 : 0) + (o?.asOf === '2026-10-01' ? 10 : 0);
      await new Promise((r) => setTimeout(r, delay));
      return { method: o?.asOf ? 'time-machine' : 'live', hits: [] };
    });
    const sim = await runSimulation(profile, queries, { dates, maxResults: 10 });
    expect(sim.runs.map((r) => `${r.queryId} ${r.asOf}`)).toEqual([
      'q01 2026-10-01',
      'q01 2026-11-01',
      'q01 2026-12-03',
      'q02 2026-10-01',
      'q02 2026-11-01',
      'q02 2026-12-03',
    ]);
  });

  it('turns a failed search into a run with the intended method and never throws', async () => {
    mockSearch.mockImplementation(async (text, o) => {
      if (text === 'beta') throw new Error('Keenable 500: boom');
      return { method: o?.asOf ? 'time-machine' : 'live', hits: [hit('https://a.test/')] };
    });
    const sim = await runSimulation(profile, queries, { dates, maxResults: 10 });
    const failed = sim.runs.filter((r) => r.queryId === 'q02');
    expect(failed.map((r) => r.method)).toEqual(['time-machine', 'time-machine', 'live']);
    expect(failed.every((r) => r.error === 'Keenable 500: boom' && r.hits.length === 0)).toBe(true);
    expect(sim.stats).toEqual({ planned: 6, done: 3, failed: 3, empty: 0, byMethod: { 'time-machine': 2, live: 1 } });
    expect(sim.notes).toEqual(['3 of 6 searches failed. First error: Keenable 500: boom']);
  });

  it('counts stats and notes empty searches', async () => {
    mockSearch.mockImplementation(async (text, o) => ({
      method: o?.asOf ? 'time-machine' : 'live',
      hits: text === 'alpha' ? [] : [hit('https://a.test/')],
    }));
    const sim = await runSimulation(profile, queries, { dates, maxResults: 10 });
    expect(sim.stats).toEqual({ planned: 6, done: 6, failed: 0, empty: 3, byMethod: { 'time-machine': 4, live: 2 } });
    expect(sim.notes).toEqual(['3 of 6 successful searches (50%) returned no results.']);
  });

  it('notes the published-before stand-in when Time Machine is unavailable', async () => {
    mockSearch.mockImplementation(async (_q, o) => ({ method: o?.asOf ? 'published-before' : 'live', hits: [hit('https://a.test/')] }));
    const sim = await runSimulation(profile, queries, { dates, maxResults: 10 });
    expect(sim.stats.byMethod).toEqual({ 'published-before': 4, live: 2 });
    expect(sim.notes).toHaveLength(1);
    expect(sim.notes[0]).toMatch(/Time Machine was unavailable/);
    expect(sim.notes[0]).toMatch(/4 past-date searches used the weaker published-before/);
  });

  it('says plainly when every search failed and still returns a Simulation', async () => {
    mockSearch.mockRejectedValue(new Error('no key'));
    const focus = { round: 2, topics: {}, intents: {}, sourceKinds: {}, reasons: [], basedOn: [], testData: true };
    const sim = await runSimulation(profile, queries, { dates, maxResults: 10, focus });
    expect(sim.stats).toEqual({ planned: 6, done: 0, failed: 6, empty: 0, byMethod: {} });
    expect(sim.notes).toEqual(['All 6 searches failed, so there are no results to rank. First error: no key']);
    expect(sim.focus).toBe(focus);
    expect(sim.profile).toBe(profile);
    expect(sim.queries).toBe(queries);
  });

  it('reports progress after each search', async () => {
    mockSearch.mockResolvedValue({ method: 'live', hits: [] });
    const onProgress = vi.fn();
    await runSimulation(profile, queries, { dates, maxResults: 10, onProgress });
    expect(onProgress).toHaveBeenCalledTimes(6);
    expect(onProgress.mock.calls.map(([p]) => p.done)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(onProgress.mock.calls.every(([p]) => p.total === 6)).toBe(true);
    expect(onProgress.mock.calls.map(([p]) => p.label)).toContain('q02 2026-11-01');
  });
});
