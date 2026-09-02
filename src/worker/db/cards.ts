import type { CardItem, CardSource } from '@shared/contract';
import type { CardRow } from './rows';
import type { RolledCard } from '../pipeline/roll';

const CARD_COLUMNS =
  'id, pack_id, slot, type, tier, finish, title, status, headline, items_json, note, sources_json, cost_usd, created_at, started_at, completed_at';

export async function listCards(db: D1Database, packId: string): Promise<CardRow[]> {
  const res = await db
    .prepare(`SELECT ${CARD_COLUMNS} FROM cards WHERE pack_id = ? ORDER BY slot`)
    .bind(packId)
    .all<CardRow>();
  return res.results ?? [];
}

// The home grid and a domain's history show every pack's card backs at once, so
// one query covers them all rather than one per pack.
export async function listCardsForPacks(db: D1Database, packIds: readonly string[]): Promise<CardRow[]> {
  if (packIds.length === 0) return [];
  const holes = packIds.map(() => '?').join(', ');
  const res = await db
    .prepare(`SELECT ${CARD_COLUMNS} FROM cards WHERE pack_id IN (${holes}) ORDER BY slot`)
    .bind(...packIds)
    .all<CardRow>();
  return res.results ?? [];
}

export interface NewCard extends RolledCard {
  id: string;
}

// Written in one batch after the roll. INSERT OR IGNORE keeps a retried claim
// on a stale pack from duplicating a slot.
export async function insertCards(
  db: D1Database,
  packId: string,
  cards: readonly NewCard[],
  createdAt: string,
): Promise<void> {
  if (cards.length === 0) return;
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO cards (id, pack_id, slot, type, tier, finish, title, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
  );
  await db.batch(
    cards.map((c) => stmt.bind(c.id, packId, c.slot, c.type, c.tier, c.finish, c.title, createdAt)),
  );
}

export async function markCardGenerating(db: D1Database, id: string, at: string): Promise<void> {
  await db
    .prepare("UPDATE cards SET status = 'generating', started_at = ? WHERE id = ?")
    .bind(at, id)
    .run();
}

export interface CardResult {
  headline: string;
  items: CardItem[];
  note?: string;
  sources: CardSource[];
  costUsd: number;
}

export async function finishCard(db: D1Database, id: string, result: CardResult, at: string): Promise<void> {
  await db
    .prepare(
      `UPDATE cards SET status = 'done', headline = ?, items_json = ?, note = ?, sources_json = ?,
       cost_usd = ?, completed_at = ? WHERE id = ?`,
    )
    .bind(
      result.headline,
      JSON.stringify(result.items),
      result.note ?? null,
      JSON.stringify(result.sources),
      result.costUsd,
      at,
      id,
    )
    .run();
}

// A failed card keeps its face - type, tier, finish and title are already
// rolled - so the app can still show the back and say what went wrong.
export async function failCard(db: D1Database, id: string, note: string, at: string): Promise<void> {
  await db
    .prepare("UPDATE cards SET status = 'failed', headline = '', note = ?, completed_at = ? WHERE id = ?")
    .bind(note, at, id)
    .run();
}

export async function getCard(db: D1Database, id: string): Promise<CardRow | null> {
  return db.prepare(`SELECT ${CARD_COLUMNS} FROM cards WHERE id = ?`).bind(id).first<CardRow>();
}
