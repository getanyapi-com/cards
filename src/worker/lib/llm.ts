// OpenRouter chat completions. One model, JSON in and out, cost captured from
// the usage block so model spend joins the same ledger as data spend.

export interface LlmResult<T> {
  value: T;
  costUsd: number;
  raw: string;
}

export interface LlmClient {
  json<T>(args: { system: string; user: string; maxTokens?: number; temperature?: number }): Promise<LlmResult<T>>;
}

export function createLlmClient(apiKey: string, model: string, fetchImpl: typeof fetch = fetch): LlmClient {
  return {
    async json<T>({
      system,
      user,
      maxTokens = 1200,
      temperature = 0.4,
    }: {
      system: string;
      user: string;
      maxTokens?: number;
      temperature?: number;
    }): Promise<LlmResult<T>> {
      const res = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
          'http-referer': 'https://getanyapi.com/cards',
          'x-title': 'AnyAPI Cards',
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          response_format: { type: 'json_object' },
          max_tokens: maxTokens,
          temperature,
          usage: { include: true },
        }),
      });
      const body = (await res.json()) as {
        error?: { message?: string };
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { cost?: number };
      };
      if (!res.ok || body.error) {
        throw new Error(`openrouter: ${res.status} ${body.error?.message ?? ''}`);
      }
      const raw = body.choices?.[0]?.message?.content ?? '';
      const value = parseJsonObject<T>(raw);
      return { value, costUsd: body.usage?.cost ?? 0, raw };
    },
  };
}

// Models sometimes wrap JSON in a code fence or add a sentence; take the
// outermost object rather than failing the card.
export function parseJsonObject<T>(raw: string): T {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) throw new Error('llm: no JSON object in reply');
  return JSON.parse(raw.slice(start, end + 1)) as T;
}
