import type { AnyApiClient, RunResult } from '../lib/anyapi';
import type { LlmClient, LlmResult } from '../lib/llm';

// The fakes the generator tests run against. A generator's whole job is to walk
// a ladder and map indexes back to real URLs, so the tests need to control what
// each rung returns and to see exactly which SKUs were called and with what.

export interface RecordedCall {
  sku: string;
  input: Record<string, unknown>;
}

export type SkuReply = { output: unknown; costUsd?: number } | Error;

export interface FakeAnyApi extends AnyApiClient {
  calls: RecordedCall[];
}

// Each SKU takes a queue: the first call gets the first reply, the next call the
// next one, and the last reply repeats. An Error in the queue is thrown, which
// is how a dead rung is tested.
export function fakeAnyApi(replies: Record<string, SkuReply[]>): FakeAnyApi {
  const calls: RecordedCall[] = [];
  const seen: Record<string, number> = {};
  return {
    calls,
    async run<T>(sku: string, input: Record<string, unknown>): Promise<RunResult<T>> {
      calls.push({ sku, input });
      const queue = replies[sku];
      if (!queue?.length) throw new Error(`fakeAnyApi: no reply configured for ${sku}`);
      const index = Math.min(seen[sku] ?? 0, queue.length - 1);
      seen[sku] = index + 1;
      const reply = queue[index]!;
      if (reply instanceof Error) throw reply;
      return { output: reply.output as T, costUsd: reply.costUsd ?? 0.001, items: 1 };
    },
  };
}

export interface FakeLlm extends LlmClient {
  prompts: Array<{ system: string; user: string }>;
}

// Replies are raw strings so a test can hand back malformed JSON and prove the
// one retry happens.
export function fakeLlm(replies: string[]): FakeLlm {
  const prompts: Array<{ system: string; user: string }> = [];
  let n = 0;
  return {
    prompts,
    async json<T>({ system, user }: { system: string; user: string }): Promise<LlmResult<T>> {
      prompts.push({ system, user });
      const raw = replies[Math.min(n, replies.length - 1)] ?? '{}';
      n += 1;
      const start = raw.indexOf('{');
      const end = raw.lastIndexOf('}');
      if (start === -1 || end <= start) throw new Error('llm: no JSON object in reply');
      return { value: JSON.parse(raw.slice(start, end + 1)) as T, costUsd: 0.0001, raw };
    },
  };
}

export const noopLog = (): void => undefined;
