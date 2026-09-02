// The only path to AnyAPI. Every call returns what it cost so the pack ledger
// and the card receipt are built from the gateway's own number, never a guess.

export interface RunResult<T = unknown> {
  output: T;
  items?: number;
  costUsd: number;
  provider?: string;
  resultId?: string;
}

export class AnyApiError extends Error {
  constructor(
    public readonly sku: string,
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(`${sku}: ${status} ${code} ${message}`);
  }
}

export interface AnyApiClient {
  run<T = unknown>(sku: string, input: Record<string, unknown>, opts?: { timeoutMs?: number }): Promise<RunResult<T>>;
}

export function createAnyApiClient(origin: string, apiKey: string, fetchImpl: typeof fetch = fetch): AnyApiClient {
  return {
    async run<T>(sku: string, input: Record<string, unknown>, opts: { timeoutMs?: number } = {}): Promise<RunResult<T>> {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 60_000);
      try {
        const res = await fetchImpl(`${origin}/v1/run/${sku}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-api-key': apiKey },
          body: JSON.stringify(input),
          signal: controller.signal,
        });
        const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (!res.ok) {
          throw new AnyApiError(
            sku,
            res.status,
            String(body.code ?? 'error'),
            String(body.error ?? res.statusText),
          );
        }
        return {
          output: body.output as T,
          items: typeof body.items === 'number' ? body.items : undefined,
          costUsd: typeof body.costUsd === 'number' ? body.costUsd : 0,
          provider: typeof body.provider === 'string' ? body.provider : undefined,
          resultId: typeof body.resultId === 'string' ? body.resultId : undefined,
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
