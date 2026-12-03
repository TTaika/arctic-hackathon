import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../shared/keenable.ts', () => ({ fetchPages: vi.fn() }));
vi.mock('../../shared/llm.ts', () => ({ askJson: vi.fn() }));

import { fetchPages } from '../../shared/keenable.ts';
import { askJson } from '../../shared/llm.ts';
import { buildProfile, profileUrls } from './profile.ts';

const fetchMock = vi.mocked(fetchPages);
const askMock = vi.mocked(askJson);

const okPages = [
  { url: 'https://plausible.io/', ok: true, title: 'Plausible', content: 'Simple, privacy-friendly analytics.' },
  { url: 'https://plausible.io/pricing', ok: true, content: 'Starts at $9/month' },
];

const llmAnswer = {
  oneLiner: 'Privacy-friendly web analytics.',
  category: 'privacy-friendly web analytics',
  audience: 'site owners',
  priceHint: 'from $9/month',
  useCases: ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
  competitors: [
    { name: 'Fathom', domain: 'https://www.usefathom.com/' },
    { name: 'Umami', domain: 'umami.is' },
    { name: 'Umami again', domain: 'https://umami.is/pricing' },
    { name: 'Plausible', domain: 'plausible.io' },
    { name: 'Plausible GitHub', domain: 'github.com/plausible' },
    { name: 'Matomo', domain: 'matomo.org' },
    { name: 'Simple Analytics', domain: 'simpleanalytics.com' },
    { name: 'Google Analytics', domain: 'analytics.google.com' },
  ],
  ownedDomains: ['https://docs.plausible.io', 'plausible.io', 'https://github.com/plausible/analytics', 'x.com/plausiblehq'],
};

beforeEach(() => {
  fetchMock.mockReset();
  askMock.mockReset();
  fetchMock.mockResolvedValue(okPages);
  askMock.mockResolvedValue(structuredClone(llmAnswer));
});

describe('buildProfile', () => {
  it('reads the homepage and pricing page', async () => {
    await buildProfile({ name: 'Plausible', url: 'https://plausible.io' });
    expect(fetchMock).toHaveBeenCalledWith(['https://plausible.io/', 'https://plausible.io/pricing'], { maxChars: 6000 });
    expect(profileUrls('plausible.io/blog')).toEqual(['https://plausible.io/blog', 'https://plausible.io/pricing']);
  });

  it('normalizes and dedupes owned domains, always keeping the product domain', async () => {
    const p = await buildProfile({ name: 'Plausible', url: 'https://www.plausible.io/' });
    expect(p.name).toBe('Plausible');
    expect(p.domain).toBe('plausible.io');
    expect(p.ownedDomains).toEqual(['plausible.io', 'github.com/plausible', 'x.com/plausiblehq']);
  });

  it('normalizes competitor domains, dedupes them and removes the product and owned domains', async () => {
    const p = await buildProfile({ name: 'Plausible', url: 'https://plausible.io' });
    const domains = p.competitors.map((c) => c.domain);
    expect(domains).toEqual(['usefathom.com', 'umami.is', 'matomo.org', 'simpleanalytics.com', 'google.com']);
    expect(domains).not.toContain('plausible.io');
    expect(domains).not.toContain('github.com/plausible');
  });

  it('caps use cases at 6 and keeps the price hint seen on the pages', async () => {
    const p = await buildProfile({ name: 'Plausible', url: 'https://plausible.io' });
    expect(p.useCases).toHaveLength(6);
    expect(p.priceHint).toBe('from $9/month');
  });

  it('keeps every competitor the customer passed, by domain or by name', async () => {
    const p = await buildProfile({
      name: 'Plausible',
      url: 'https://plausible.io',
      competitors: ['https://www.pirsch.io', 'Fathom', 'Some Tiny Tool'],
    });
    expect(askMock.mock.calls[0][0].prompt).toContain('- Some Tiny Tool');
    expect(p.competitors.slice(0, 3)).toEqual([
      { name: 'pirsch.io', domain: 'pirsch.io' },
      { name: 'Fathom', domain: 'usefathom.com' },
      { name: 'Some Tiny Tool', domain: '' },
    ]);
    expect(p.competitors.filter((c) => c.domain === 'usefathom.com')).toHaveLength(1);
  });

  it('caps competitors at 8 without dropping customer ones', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ name: `C${i}`, domain: `c${i}.com` }));
    askMock.mockResolvedValue({ ...llmAnswer, competitors: many });
    const p = await buildProfile({ name: 'Plausible', url: 'https://plausible.io', competitors: ['x1.com', 'x2.com'] });
    expect(p.competitors).toHaveLength(8);
    expect(p.competitors.map((c) => c.domain).slice(0, 2)).toEqual(['x1.com', 'x2.com']);
  });

  it('still asks the LLM when every page fails, says so, and drops the price hint', async () => {
    fetchMock.mockResolvedValue(okPages.map((pg) => ({ url: pg.url, ok: false, content: '', error: 'boom' })));
    const p = await buildProfile({ name: 'Plausible', url: 'https://plausible.io', description: 'analytics' });
    const prompt = askMock.mock.calls[0][0].prompt;
    expect(prompt).toContain('could not be read');
    expect(prompt).toContain('analytics');
    expect(prompt).not.toContain('--- PAGE');
    expect(p.priceHint).toBeUndefined();
    expect(p.category).toBe('privacy-friendly web analytics');
  });

  it('skips a failed page but uses the others', async () => {
    fetchMock.mockResolvedValue([okPages[0], { url: okPages[1].url, ok: false, content: '', error: '404' }]);
    await buildProfile({ name: 'Plausible', url: 'https://plausible.io' });
    const prompt = askMock.mock.calls[0][0].prompt;
    expect(prompt).toContain('--- PAGE https://plausible.io/');
    expect(prompt).not.toContain('--- PAGE https://plausible.io/pricing');
  });

  it('throws on an unusable LLM answer instead of making up a profile', async () => {
    askMock.mockResolvedValue({ audience: 'x' });
    await expect(buildProfile({ name: 'P', url: 'https://plausible.io' })).rejects.toThrow(/oneLiner or category/);
    askMock.mockResolvedValue(['not', 'an', 'object']);
    await expect(buildProfile({ name: 'P', url: 'https://plausible.io' })).rejects.toThrow(/JSON object/);
  });

  it('lets the LLM error through', async () => {
    askMock.mockRejectedValue(new Error('Missing ANTHROPIC_API_KEY'));
    await expect(buildProfile({ name: 'P', url: 'https://plausible.io' })).rejects.toThrow(/ANTHROPIC_API_KEY/);
  });

  it('drops bare platform roots from owned domains but keeps handles and subdomains', async () => {
    askMock.mockResolvedValue({
      ...llmAnswer,
      ownedDomains: [
        'github.com', 'https://x.com/', 'reddit.com', 'medium.com', 'substack.com', 'youtube.com/watch?v=1',
        'github.com/plausible', 'x.com/plausiblehq', 'https://plausible.substack.com/p/hello',
      ],
    });
    const p = await buildProfile({ name: 'Plausible', url: 'https://plausible.io' });
    expect(p.ownedDomains).toEqual(['plausible.io', 'github.com/plausible', 'x.com/plausiblehq', 'plausible.substack.com']);
  });

  it('gives a competitor on a bare platform root an empty domain', async () => {
    askMock.mockResolvedValue({
      ...llmAnswer,
      competitors: [
        { name: 'Some OSS tool', domain: 'https://github.com' },
        { name: 'Umami', domain: 'github.com/umami-software' },
      ],
    });
    const p = await buildProfile({ name: 'Plausible', url: 'https://plausible.io', competitors: ['medium.com'] });
    expect(p.competitors).toEqual([
      { name: 'medium.com', domain: '' },
      { name: 'Some OSS tool', domain: '' },
      { name: 'Umami', domain: 'github.com/umami-software' },
    ]);
  });

  it('rejects an invalid product URL', async () => {
    await expect(buildProfile({ name: 'P', url: 'not a url' })).rejects.toThrow(/not a valid product URL/);
  });
});
