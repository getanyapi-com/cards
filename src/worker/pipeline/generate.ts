import type { CardType, CompanyProfile, PackEvent, Palette } from '@shared/contract';
import { addPackCost, failPack, getPack, readyPack, savePackProfile } from '../db/packs';
import { failCard, finishCard, getCard, insertCards, listCards, markCardGenerating } from '../db/cards';
import { addSpend, getSpendDay } from '../db/spend';
import { recordDomainFailure } from '../db/failures';
import { rowToCard, type CardRow, type PackRow } from '../db/rows';
import { loadPackFromRow } from '../db/view';
import { GENERATORS } from '../generators/index';
import { ProfileError, buildProfile } from '../profile';
import type { AnyApiClient } from '../lib/anyapi';
import type { LlmClient } from '../lib/llm';
import type { Log } from '../lib/log';
import { newId, nowIso } from '../lib/ids';
import { buildPalette } from '../lib/palette';
import { cardCostUsd, isOpen } from '../lib/spend';
import { rollPack } from './roll';

export interface GenerateDeps {
  db: D1Database;
  anyapi: AnyApiClient;
  llm: LlmClient;
  log: Log;
  capUsd: number;
  emit: (event: PackEvent) => Promise<void>;
  fetchImpl?: typeof fetch;
}

const PROFILE_FALLBACK_REASON = 'We could not read that site just now. Try again in a minute.';
const CARD_FAILED_NOTE = 'This card could not be printed today.';
const BUDGET_NOTE = "The day's budget ran out before this card was printed.";

// The one place a pack is turned into five real cards. Written so it can be
// picked up again: a re-claim after a stale run regenerates only what is still
// pending and leaves finished cards alone.
export async function generatePack(deps: GenerateDeps, packRow: PackRow): Promise<void> {
  const { db, log } = deps;
  const started = Date.now();
  const profile = packRow.profile_json
    ? (JSON.parse(packRow.profile_json) as CompanyProfile)
    : await runProfileStep(deps, packRow);
  if (!profile) return;

  const cardRows = await ensureCards(deps, packRow, profile);
  if (!cardRows) return;

  const pending = cardRows.filter((row) => row.status === 'pending' || row.status === 'generating');
  await Promise.allSettled(pending.map((row) => generateCard(deps, packRow, profile, row)));

  await readyPack(db, packRow.id, nowIso());
  log('pack ready', { packId: packRow.id, domain: packRow.domain, ms: Date.now() - started });
  await emitPack(deps, packRow.id);
}

// The profile is the only step that can kill a whole pack: with no idea what
// the company is, no card has anything to ask about.
async function runProfileStep(deps: GenerateDeps, packRow: PackRow): Promise<CompanyProfile | null> {
  const { db, log } = deps;
  const started = Date.now();
  let built: Awaited<ReturnType<typeof buildProfile>>;
  try {
    built = await buildProfile(packRow.domain, { anyapi: deps.anyapi, llm: deps.llm, log });
  } catch (err) {
    const known = err instanceof ProfileError;
    const reason = known ? err.reason : PROFILE_FALLBACK_REASON;
    log('profile failed', { packId: packRow.id, domain: packRow.domain, known, ms: Date.now() - started });
    await failPack(db, packRow.id, reason, nowIso());
    // Only a site we definitely could not read is remembered for the day; a
    // transient error should not lock the domain out until midnight.
    if (known) await recordDomainFailure(db, packRow.domain, packRow.date, reason);
    await deps.emit({ type: 'failed', reason });
    await emitPack(deps, packRow.id);
    return null;
  }

  const palette: Palette = await buildPalette(packRow.domain, built.logoCandidates, deps.fetchImpl);
  await savePackProfile(db, packRow.id, JSON.stringify(built.profile), JSON.stringify(palette));
  const cost = cardCostUsd(built.modelCostUsd, built.sources);
  await addPackCost(db, packRow.id, cost);
  await addSpend(db, packRow.date, cost);
  log('profile done', { packId: packRow.id, domain: packRow.domain, costUsd: cost, ms: Date.now() - started });
  await deps.emit({ type: 'profile', profile: built.profile, palette });
  return built.profile;
}

async function ensureCards(
  deps: GenerateDeps,
  packRow: PackRow,
  profile: CompanyProfile,
): Promise<CardRow[] | null> {
  const { db, log } = deps;
  const existing = await listCards(db, packRow.id);
  if (existing.length > 0) return existing;

  const available = Object.values(GENERATORS)
    .filter((g) => g.applies(profile))
    .map((g) => g.type);
  const rolled = rollPack(packRow.seed, available);
  if (rolled.length === 0) {
    const reason = 'We could not find anything worth printing about that company.';
    log('roll empty', { packId: packRow.id, domain: packRow.domain });
    await failPack(db, packRow.id, reason, nowIso());
    await deps.emit({ type: 'failed', reason });
    await emitPack(deps, packRow.id);
    return null;
  }
  await insertCards(db, packRow.id, rolled.map((r) => ({ ...r, id: newId() })), nowIso());
  return listCards(db, packRow.id);
}

async function generateCard(
  deps: GenerateDeps,
  packRow: PackRow,
  profile: CompanyProfile,
  row: CardRow,
): Promise<void> {
  const { db, log } = deps;
  const started = Date.now();
  const type = row.type as CardType;

  // The cap is re-read per card, not once per pack: five cards run at once and
  // the day can run out between the first and the last.
  const spend = await getSpendDay(db, packRow.date);
  if (!isOpen(spend.spent_usd, deps.capUsd)) {
    log('card skipped', {
      reason: 'budget',
      packId: packRow.id,
      cardType: type,
      spentUsd: spend.spent_usd,
      capUsd: deps.capUsd,
    });
    await failCard(db, row.id, BUDGET_NOTE, nowIso());
    await emitCard(deps, row.id);
    return;
  }

  await markCardGenerating(db, row.id, nowIso());
  const generator = GENERATORS[type];
  try {
    if (!generator) throw new Error(`no generator for ${type}`);
    const out = await generator.generate({ profile, anyapi: deps.anyapi, llm: deps.llm, log });
    const costUsd = cardCostUsd(out.modelCostUsd, out.sources);
    await finishCard(
      db,
      row.id,
      {
        headline: out.headline,
        items: out.items,
        ...(out.note ? { note: out.note } : {}),
        sources: out.sources,
        costUsd,
      },
      nowIso(),
    );
    await addPackCost(db, packRow.id, costUsd);
    await addSpend(db, packRow.date, costUsd);
    log('card done', { packId: packRow.id, cardType: type, costUsd, ms: Date.now() - started });
  } catch (err) {
    // The upstream message can name a provider or carry a body, so it goes to
    // the log and never to the visitor.
    log('card failed', {
      packId: packRow.id,
      cardType: type,
      ms: Date.now() - started,
      error: err instanceof Error ? err.message : String(err),
    });
    await failCard(db, row.id, CARD_FAILED_NOTE, nowIso());
  }
  await emitCard(deps, row.id);
}

async function emitCard(deps: GenerateDeps, cardId: string): Promise<void> {
  const fresh = await getCard(deps.db, cardId);
  if (fresh) await deps.emit({ type: 'card', card: rowToCard(fresh) });
}

async function emitPack(deps: GenerateDeps, packId: string): Promise<void> {
  const row = await getPack(deps.db, packId);
  if (row) await deps.emit({ type: 'pack', pack: await loadPackFromRow(deps.db, row) });
}
