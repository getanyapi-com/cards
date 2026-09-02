import type { Env } from '../env';
import { createAnyApiClient, type AnyApiClient } from '../lib/anyapi';
import { createLlmClient, type LlmClient } from '../lib/llm';

// One place that turns bindings into clients, so no route reaches for a key.
export function clientsFor(env: Env): { anyapi: AnyApiClient; llm: LlmClient } {
  return {
    anyapi: createAnyApiClient(env.ANYAPI_ORIGIN, env.ANYAPI_API_KEY),
    llm: createLlmClient(env.OPENROUTER_API_KEY, env.OPENROUTER_MODEL),
  };
}
