// Builds one profile and one card for one domain against the real APIs, then
// prints the card and what it cost. This is how every fixture under
// src/worker/generators/fixtures came to exist.
//
//   npx tsx --tsconfig tsconfig.worker.json scripts/run-card.ts linear.app subreddits
//   npx tsx --tsconfig tsconfig.worker.json scripts/run-card.ts linear.app profile --record .fixtures
//
// The --tsconfig flag is what teaches tsx the @shared path alias the Worker uses.
//
// Reads ANYAPI_API_KEY and OPENROUTER_API_KEY from .dev.vars. Never prints them.

import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createAnyApiClient, type AnyApiClient } from '../src/worker/lib/anyapi.ts';
import { createLlmClient } from '../src/worker/lib/llm.ts';
import { buildProfile, ProfileError } from '../src/worker/profile.ts';
import { GENERATORS } from '../src/worker/generators/index.ts';
import type { CardType } from '../src/shared/contract.ts';

function readDevVars(path = '.dev.vars'): Record<string, string> {
  if (!existsSync(path)) throw new Error(`${path} is missing. Copy .dev.vars.example and fill it in.`);
  const out: Record<string, string> = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (match?.[1]) out[match[1]] = (match[2] ?? '').trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

// Wraps the client so every response can be saved verbatim. Fixtures built from
// a live run are the only kind worth testing against.
function recording(client: AnyApiClient, dir: string): AnyApiClient {
  mkdirSync(dir, { recursive: true });
  let n = 0;
  return {
    async run(sku, input, opts) {
      const result = await client.run(sku, input, opts);
      n += 1;
      writeFileSync(join(dir, `${String(n).padStart(2, '0')}-${sku}.json`), JSON.stringify({ sku, input, result }, null, 2));
      return result;
    },
  };
}

async function main(): Promise<void> {
  const [domain, cardName, ...rest] = process.argv.slice(2);
  if (!domain || !cardName) {
    console.error('usage: run-card.ts <domain> <profile|cardType> [--record <dir>]');
    process.exit(2);
  }
  const recordAt = rest.includes('--record') ? rest[rest.indexOf('--record') + 1] : undefined;
  const vars = readDevVars();
  if (!vars.ANYAPI_API_KEY || !vars.OPENROUTER_API_KEY) throw new Error('.dev.vars is missing a key');

  const base = createAnyApiClient(vars.ANYAPI_ORIGIN ?? 'https://api.getanyapi.com', vars.ANYAPI_API_KEY);
  const anyapi = recordAt ? recording(base, recordAt) : base;
  const llm = createLlmClient(vars.OPENROUTER_API_KEY, vars.OPENROUTER_MODEL ?? 'z-ai/glm-5.3-flash');
  const log = (msg: string, data?: Record<string, unknown>) =>
    console.error(`  . ${msg}${data ? ` ${JSON.stringify(data)}` : ''}`);

  const started = Date.now();
  const profile = await buildProfile(domain, { anyapi, llm, log });
  const dataUsd = profile.sources.reduce((s, x) => s + x.costUsd, 0);

  if (cardName === 'profile') {
    console.log(
      JSON.stringify(
        { profile: profile.profile, logoCandidates: profile.logoCandidates, sources: profile.sources, modelCostUsd: profile.modelCostUsd },
        null,
        2,
      ),
    );
    console.error(`\nprofile: data $${dataUsd.toFixed(6)} + model $${profile.modelCostUsd.toFixed(6)} in ${Date.now() - started}ms`);
    return;
  }

  const generator = GENERATORS[cardName as CardType];
  if (!generator) throw new Error(`unknown card: ${cardName}. One of: ${Object.keys(GENERATORS).join(', ')}`);
  if (!generator.applies(profile.profile)) throw new Error(`${cardName} does not apply to ${domain}`);

  const card = await generator.generate({ profile: profile.profile, anyapi, llm, log });
  const cardData = card.sources.reduce((s, x) => s + x.costUsd, 0);
  console.log(
    JSON.stringify(
      { domain, card: cardName, profile: profile.profile, generated: card, costUsd: { profileData: dataUsd, profileModel: profile.modelCostUsd, cardData, cardModel: card.modelCostUsd } },
      null,
      2,
    ),
  );
  const total = dataUsd + profile.modelCostUsd + cardData + card.modelCostUsd;
  console.error(`\n${cardName} for ${domain}: total $${total.toFixed(6)} in ${Date.now() - started}ms`);
}

main().catch((error) => {
  console.error(error instanceof ProfileError ? `profile failed: ${error.reason}` : error);
  process.exit(1);
});
