import type { PackRow } from './rows';

const PACK_COLUMNS =
  'id, domain, date, seed, status, palette_json, profile_json, failure_reason, total_cost_usd, created_at, completed_at, generation_started_at';

export async function getPack(db: D1Database, id: string): Promise<PackRow | null> {
  return db.prepare(`SELECT ${PACK_COLUMNS} FROM packs WHERE id = ?`).bind(id).first<PackRow>();
}

export async function getPackForDay(db: D1Database, domain: string, date: string): Promise<PackRow | null> {
  return db
    .prepare(`SELECT ${PACK_COLUMNS} FROM packs WHERE domain = ? AND date = ?`)
    .bind(domain, date)
    .first<PackRow>();
}

export interface NewPack {
  id: string;
  domain: string;
  date: string;
  seed: number;
  paletteJson: string;
  createdAt: string;
}

// Two visitors can type the same domain in the same second. The unique index on
// (domain, date) decides; the loser reads the winner's row.
export async function insertPack(db: D1Database, pack: NewPack): Promise<boolean> {
  const res = await db
    .prepare(
      `INSERT OR IGNORE INTO packs (id, domain, date, seed, status, palette_json, total_cost_usd, created_at)
       VALUES (?, ?, ?, ?, 'printing', ?, 0, ?)`,
    )
    .bind(pack.id, pack.domain, pack.date, pack.seed, pack.paletteJson, pack.createdAt)
    .run();
  return (res.meta.changes ?? 0) > 0;
}

// The claim. Returns true only for the request that won it, so generation runs
// once even when three people open the same pack at once.
export async function claimPack(
  db: D1Database,
  id: string,
  now: string,
  staleBefore: string,
): Promise<boolean> {
  const res = await db
    .prepare(
      `UPDATE packs SET generation_started_at = ?
       WHERE id = ? AND status = 'printing'
         AND (generation_started_at IS NULL OR generation_started_at < ?)`,
    )
    .bind(now, id, staleBefore)
    .run();
  return (res.meta.changes ?? 0) > 0;
}

export async function savePackProfile(
  db: D1Database,
  id: string,
  profileJson: string,
  paletteJson: string,
): Promise<void> {
  await db
    .prepare('UPDATE packs SET profile_json = ?, palette_json = ? WHERE id = ?')
    .bind(profileJson, paletteJson, id)
    .run();
}

export async function failPack(db: D1Database, id: string, reason: string, at: string): Promise<void> {
  await db
    .prepare("UPDATE packs SET status = 'failed', failure_reason = ?, completed_at = ? WHERE id = ?")
    .bind(reason, at, id)
    .run();
}

export async function readyPack(db: D1Database, id: string, at: string): Promise<void> {
  await db
    .prepare("UPDATE packs SET status = 'ready', completed_at = ? WHERE id = ?")
    .bind(at, id)
    .run();
}

// Never read-modify-write a running total; two cards finish at the same moment.
export async function addPackCost(db: D1Database, id: string, usd: number): Promise<void> {
  await db.prepare('UPDATE packs SET total_cost_usd = total_cost_usd + ? WHERE id = ?').bind(usd, id).run();
}

export async function listRecentPacks(db: D1Database, limit: number): Promise<PackRow[]> {
  const res = await db
    .prepare(
      `SELECT ${PACK_COLUMNS} FROM packs WHERE status != 'failed' ORDER BY created_at DESC LIMIT ?`,
    )
    .bind(limit)
    .all<PackRow>();
  return res.results ?? [];
}

// One row per day at most, so the history of a domain is naturally small.
export async function listDomainPacks(db: D1Database, domain: string): Promise<PackRow[]> {
  const res = await db
    .prepare(`SELECT ${PACK_COLUMNS} FROM packs WHERE domain = ? ORDER BY date DESC`)
    .bind(domain)
    .all<PackRow>();
  return res.results ?? [];
}
