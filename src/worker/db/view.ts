import type { Pack, PackSummary } from '@shared/contract';
import { listCards, listCardsForPacks } from './cards';
import { getPack } from './packs';
import { rowToPack, rowToSummary, type PackRow } from './rows';

// Reading a pack always means reading its cards too. Composing that here keeps
// every route and the generator loop on one shape of the truth.

export async function loadPack(db: D1Database, id: string): Promise<Pack | null> {
  const row = await getPack(db, id);
  if (!row) return null;
  return rowToPack(row, await listCards(db, id));
}

export async function loadPackFromRow(db: D1Database, row: PackRow): Promise<Pack> {
  return rowToPack(row, await listCards(db, row.id));
}

export async function loadSummaries(db: D1Database, rows: readonly PackRow[]): Promise<PackSummary[]> {
  const cardRows = await listCardsForPacks(db, rows.map((r) => r.id));
  return rows.map((row) => rowToSummary(row, cardRows.filter((c) => c.pack_id === row.id)));
}
