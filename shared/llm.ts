// One way to ask Claude for JSON. Cached on disk and limited in concurrency.
import Anthropic from '@anthropic-ai/sdk';
import { cached, limiter } from './cache.ts';
import { env, requireEnv } from './env.ts';

const limit = limiter(Number(process.env.LLM_CONCURRENCY ?? 12));
let client: Anthropic | undefined;

export interface AskOptions {
  system?: string;
  prompt: string;
  maxTokens?: number;
  /** Defaults to LLM_MODEL or claude-sonnet-5-5. Use 'claude-haiku-5-5' for bulk, simple judgments. */
  model?: string;
}

export async function askText(opts: AskOptions): Promise<string> {
  const model = opts.model ?? env('LLM_MODEL') ?? 'claude-sonnet-5-5';
  const maxTokens = opts.maxTokens ?? 4000;
  return cached('llm', { model, system: opts.system, prompt: opts.prompt, maxTokens }, () =>
    limit(async () => {
      client ??= new Anthropic({ apiKey: requireEnv('ANTHROPIC_API_KEY'), maxRetries: 4 });
      const res = await client.messages.create({
        model,
        max_tokens: maxTokens,
        ...(opts.system ? { system: opts.system } : {}),
        messages: [{ role: 'user', content: opts.prompt }],
      });
      return res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    }),
  );
}

/**
 * Asks for JSON and parses it. Describe the exact JSON shape in the prompt.
 * Throws if the answer holds no parsable JSON.
 */
export async function askJson<T>(opts: AskOptions): Promise<T> {
  const text = await askText({
    ...opts,
    system: `${opts.system ?? ''}\nAnswer with JSON only. No prose, no code fences.`.trim(),
  });
  return extractJson<T>(text);
}

export function extractJson<T>(text: string): T {
  const cleaned = text.replace(/```(?:json)?/g, '').trim();
  const start = cleaned.search(/[[{]/);
  if (start < 0) throw new Error(`LLM answer holds no JSON: ${text.slice(0, 200)}`);
  const open = cleaned[start];
  const close = open === '{' ? '}' : ']';
  const end = cleaned.lastIndexOf(close);
  if (end <= start) throw new Error(`LLM answer holds unfinished JSON: ${text.slice(0, 200)}`);
  return JSON.parse(cleaned.slice(start, end + 1)) as T;
}

export function llmConfigured(): boolean {
  return Boolean(env('ANTHROPIC_API_KEY'));
}
