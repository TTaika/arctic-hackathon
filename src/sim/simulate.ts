// runSimulation: owned by hub-sim-w3.
// Runs every query on every simulated date. Past dates go through Keenable Time Machine
// (or its published-before stand-in), the last date runs live.
import { search } from '../../shared/keenable.ts';
import type { SearchMethod, SearchRun, SimApi, SimulationStats } from '../../shared/types.ts';

export const runSimulation: SimApi['runSimulation'] = async (profile, queries, opts) => {
  const dates = [...opts.dates].sort();
  const last = dates.length - 1;
  const total = queries.length * dates.length;
  let finished = 0;

  const jobs = queries.flatMap((q) =>
    dates.map(async (date, di): Promise<SearchRun> => {
      const isLive = di === last;
      const intended: SearchMethod = isLive ? 'live' : 'time-machine';
      let run: SearchRun;
      try {
        const r = await search(q.text, isLive ? { maxResults: opts.maxResults } : { asOf: date, maxResults: opts.maxResults });
        run = { queryId: q.id, asOf: date, method: r.method, hits: r.hits };
      } catch (e) {
        run = { queryId: q.id, asOf: date, method: intended, hits: [], error: errorMessage(e) };
      }
      finished++;
      try {
        opts.onProgress?.({ done: finished, total, label: `${q.id} ${date}` });
      } catch {
        // A broken progress callback must not lose a search result.
      }
      return run;
    }),
  );

  // Promise.all keeps input order, so runs are by query, then by date.
  const runs = await Promise.all(jobs);
  const stats = computeStats(runs, total);
  return { profile, queries, dates, runs, stats, notes: buildNotes(runs, stats), focus: opts.focus };
};

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function computeStats(runs: SearchRun[], planned: number): SimulationStats {
  const stats: SimulationStats = { planned, done: 0, failed: 0, empty: 0, byMethod: {} };
  for (const r of runs) {
    if (r.error !== undefined) {
      stats.failed++;
      continue;
    }
    stats.done++;
    if (r.hits.length === 0) stats.empty++;
    stats.byMethod[r.method] = (stats.byMethod[r.method] ?? 0) + 1;
  }
  return stats;
}

function pct(n: number, of: number): string {
  return `${Math.round((n / of) * 100)}%`;
}

export function buildNotes(runs: SearchRun[], stats: SimulationStats): string[] {
  const notes: string[] = [];
  if (stats.planned === 0) {
    notes.push('No searches were planned: there were no queries or no dates.');
    return notes;
  }
  if (stats.done === 0) {
    const first = runs.find((r) => r.error !== undefined)?.error;
    notes.push(`All ${stats.planned} searches failed, so there are no results to rank.${first ? ` First error: ${first}` : ''}`);
    return notes;
  }

  const before = stats.byMethod['published-before'] ?? 0;
  if (before > 0) {
    notes.push(
      `Keenable Time Machine was unavailable, so ${before} past-date searches used the weaker published-before stand-in ` +
        `(today's index limited to pages published before the date), not the web as it was then.`,
    );
  }
  if (stats.empty > 0) {
    notes.push(`${stats.empty} of ${stats.done} successful searches (${pct(stats.empty, stats.done)}) returned no results.`);
  }
  if (stats.failed > 0) {
    const first = runs.find((r) => r.error !== undefined)?.error ?? '';
    notes.push(`${stats.failed} of ${stats.planned} searches failed. First error: ${first}`);
  }
  return notes;
}
