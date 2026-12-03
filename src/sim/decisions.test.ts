import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductProfile, SearchHit, SimQuery, Simulation } from '../../shared/types.ts';

vi.mock('../../shared/llm.ts', () => ({ askJson: vi.fn() }));
vi.mock('../../shared/keenable.ts', () => ({ fetchPages: vi.fn() }));

import { fetchPages } from '../../shared/keenable.ts';
import { askJson } from '../../shared/llm.ts';
import { namesMatch, pickPages, simulateDecisions } from './decisions.ts';

const askJsonMock = vi.mocked(askJson);
const fetchPagesMock = vi.mocked(fetchPages);

const profile: ProductProfile = {
  name: 'Plausible Analytics',
  domain: 'plausible.io',
  oneLiner: 'Privacy-friendly web analytics',
  category: 'privacy-friendly web analytics',
  audience: 'site owners',
  useCases: ['website traffic stats'],
  competitors: [
    { name: 'Fathom Analytics', domain: 'usefathom.com' },
    { name: 'Matomo', domain: 'matomo.org' },
  ],
  ownedDomains: ['plausible.io'],
};

const hit = (rank: number, url: string): SearchHit => {
  const domain = new URL(url).hostname.replace(/^www\./, '');
  return { rank, url, domain, title: `Title ${rank}`, snippet: '' };
};

const q = (id: string, text = 'best privacy-friendly web analytics'): SimQuery => ({
  id,
  text,
  intent: 'category',
  topic: 't',
  persona: 'shopping agent',
  budget: 'under $20/month',
  detail: 'short',
  namesProduct: false,
});

const HITS = [
  hit(1, 'https://reviews.example/best-analytics'),
  hit(2, 'https://blog.other/analytics-tools'),
  hit(3, 'https://news.site/privacy'),
];

function sim(queries: SimQuery[], hitsFor: (id: string) => SearchHit[] = () => HITS, error?: string): Simulation {
  const dates = ['2026-11-01', '2026-12-03'];
  return {
    profile,
    queries,
    dates,
    runs: queries.flatMap((qq) =>
      dates.map((asOf, i) => ({
        queryId: qq.id,
        asOf,
        method: 'time-machine' as const,
        // Older date has a different page, to prove only the latest run is read.
        hits: i === 0 ? [hit(1, 'https://old.example/x')] : hitsFor(qq.id),
        ...(i === 1 && error ? { error } : {}),
      })),
    ),
    stats: { planned: 0, done: 0, failed: 0, empty: 0, byMethod: {} },
    notes: [],
  };
}

beforeEach(() => {
  askJsonMock.mockReset();
  fetchPagesMock.mockReset();
  fetchPagesMock.mockImplementation(async (urls) =>
    urls.map((url) => ({ url, ok: true, content: `Neutral review text about web analytics tools at ${url}.` })),
  );
});

describe('pickPages', () => {
  it('takes one page per domain in rank order, up to 5', () => {
    const hits = [
      hit(1, 'https://a.com/1'),
      hit(2, 'https://a.com/2'),
      hit(3, 'https://b.com/1'),
      hit(4, 'https://c.com/1'),
      hit(5, 'https://b.com/2'),
      hit(6, 'https://d.com/1'),
      hit(7, 'https://e.com/1'),
      hit(8, 'https://f.com/1'),
    ];
    expect(pickPages(hits).map((h) => h.url)).toEqual([
      'https://a.com/1',
      'https://b.com/1',
      'https://c.com/1',
      'https://d.com/1',
      'https://e.com/1',
    ]);
  });
});

describe('namesMatch', () => {
  it('matches case- and punctuation-insensitively, by token prefix and by domain', () => {
    expect(namesMatch('plausible', 'Plausible Analytics', 'plausible.io')).toBe(true);
    expect(namesMatch('PLAUSIBLE ANALYTICS (cloud)', 'Plausible Analytics', 'plausible.io')).toBe(true);
    expect(namesMatch('Plausible.io', 'Plausible Analytics', 'plausible.io')).toBe(true);
    expect(namesMatch('SimpleAnalytics', 'Simple Analytics', 'simpleanalytics.com')).toBe(true);
    expect(namesMatch('Analytics', 'Plausible Analytics', 'plausible.io')).toBe(false);
    expect(namesMatch('Fathom', 'Plausible Analytics', 'plausible.io')).toBe(false);
  });
});

describe('simulateDecisions', () => {
  it('reads only the latest run, one page per domain, and fetches about 3000 chars', async () => {
    const hits = [hit(1, 'https://a.com/1'), hit(2, 'https://a.com/2'), hit(3, 'https://b.com/1')];
    askJsonMock.mockResolvedValue({ considered: [], chosenProduct: null, citations: [], reasoning: 'No basis.' });
    const out = await simulateDecisions(sim([q('q01')], () => hits));
    expect(fetchPagesMock).toHaveBeenCalledWith(['https://a.com/1', 'https://b.com/1'], { maxChars: 3000 });
    expect(out[0].readUrls).toEqual(['https://a.com/1', 'https://b.com/1']);
    expect(out[0].asOf).toBe('2026-12-03');
  });

  it('keeps only citations that are among the pages read, and fills their domain', async () => {
    askJsonMock.mockResolvedValue({
      considered: ['Fathom Analytics'],
      chosenProduct: 'Fathom Analytics',
      vendorDomain: 'usefathom.com',
      citations: [
        { url: 'https://news.site/privacy', why: 'Privacy angle.' },
        { url: 'https://invented.example/page', why: 'Not read.' },
        { url: 'https://reviews.example/best-analytics/', why: 'Trailing slash still counts.' },
      ],
      reasoning: 'Fathom fits.',
    });
    const [d] = await simulateDecisions(sim([q('q01')]));
    expect(d.citations).toEqual([
      { url: 'https://reviews.example/best-analytics', domain: 'reviews.example', why: 'Trailing slash still counts.' },
      { url: 'https://news.site/privacy', domain: 'news.site', why: 'Privacy angle.' },
    ]);
    expect(d.citations.every((c) => d.readUrls.includes(c.url))).toBe(true);
    expect(d.chosenDomain).toBe('usefathom.com');
    expect(d.customerChosen).toBe(false);
    expect(d.customerConsidered).toBe(false);
  });

  it('marks the customer chosen by name, whatever the model claims about domains', async () => {
    askJsonMock.mockResolvedValue({
      considered: ['Fathom', 'plausible'],
      chosenProduct: 'Plausible',
      vendorDomain: null,
      citations: [],
      reasoning: 'Cheapest.',
    });
    const [d] = await simulateDecisions(sim([q('q01')]));
    expect(d.customerChosen).toBe(true);
    expect(d.customerConsidered).toBe(true);
    expect(d.chosenDomain).toBe('plausible.io');
  });

  it('marks the customer chosen by vendor domain', async () => {
    askJsonMock.mockResolvedValue({
      considered: ['Some Privacy Tool'],
      chosenProduct: 'Some Privacy Tool',
      vendorDomain: 'https://www.plausible.io/pricing',
      citations: [],
      reasoning: 'x',
    });
    const [d] = await simulateDecisions(sim([q('q01')]));
    expect(d.customerChosen).toBe(true);
    expect(d.customerConsidered).toBe(true);
    expect(d.chosenDomain).toBe('plausible.io');
  });

  it('marks the customer considered but not chosen', async () => {
    askJsonMock.mockResolvedValue({
      considered: ['Plausible Analytics', 'Matomo'],
      chosenProduct: 'Matomo',
      citations: [],
      reasoning: 'x',
    });
    const [d] = await simulateDecisions(sim([q('q01')]));
    expect(d.customerConsidered).toBe(true);
    expect(d.customerChosen).toBe(false);
    expect(d.chosenDomain).toBe('matomo.org');
  });

  it('leaves chosenDomain null for an unknown vendor', async () => {
    askJsonMock.mockResolvedValue({
      considered: ['Umami'],
      chosenProduct: 'Umami',
      vendorDomain: 'umami.is',
      citations: [],
      reasoning: 'x',
    });
    const [d] = await simulateDecisions(sim([q('q01')]));
    expect(d.chosenProduct).toBe('Umami');
    expect(d.chosenDomain).toBeNull();
  });

  it('records a null choice', async () => {
    askJsonMock.mockResolvedValue({ considered: [], chosenProduct: null, vendorDomain: null, citations: [], reasoning: 'Pages are news.' });
    const [d] = await simulateDecisions(sim([q('q01')]));
    expect(d.chosenProduct).toBeNull();
    expect(d.chosenDomain).toBeNull();
    expect(d.customerChosen).toBe(false);
    expect(d.reasoning).toBe('Pages are news.');
  });

  it('yields no decision for a failed LLM call, failed fetches, a failed or empty run, and never throws', async () => {
    const queries = [q('q01'), q('q02'), q('q03'), q('q04')];
    askJsonMock.mockImplementation(async (opts) => {
      if (opts.prompt.includes('llm fails')) throw new Error('boom');
      return { considered: [], chosenProduct: 'Matomo', citations: [], reasoning: 'x' };
    });
    queries[0].text = 'llm fails here';
    fetchPagesMock.mockImplementation(async (urls) =>
      urls.map((url) =>
        url.includes('dead') ? { url, ok: false, content: '', error: 'x' } : { url, ok: true, content: 'text' },
      ),
    );
    const s = sim(queries, (id) => (id === 'q02' ? [hit(1, 'https://dead.example/a')] : id === 'q03' ? [] : HITS));
    const progress: number[] = [];
    const out = await simulateDecisions(s, { onProgress: (p) => progress.push(p.done) });
    expect(out.map((d) => d.queryId)).toEqual(['q04']);
    // q03 has no hits and is skipped; the other three report progress.
    expect(progress.sort()).toEqual([1, 2, 3]);

    const errored = sim([q('q09')], () => HITS, 'search failed');
    expect(await simulateDecisions(errored)).toEqual([]);
  });

  it('never tells the model the customer name or domain', async () => {
    askJsonMock.mockResolvedValue({ considered: [], chosenProduct: null, citations: [], reasoning: 'x' });
    await simulateDecisions(sim([q('q01')]));
    const { system, prompt } = askJsonMock.mock.calls[0][0];
    const all = `${system ?? ''}\n${prompt}`.toLowerCase();
    expect(all).not.toContain('plausible');
    expect(all).toContain('best privacy-friendly web analytics');
    expect(all).toContain('shopping agent');
    expect(all).toContain('under $20/month');
  });
});
