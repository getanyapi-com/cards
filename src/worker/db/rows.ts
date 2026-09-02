import type { Card, CardItem, CardSource, CardStatus, CardType, CompanyProfile, Finish, Pack, PackStatus, PackSummary, Palette, Tier } from '@shared/contract';

// The database stores JSON columns as text. These are the only two places that
// know that, so no route ever holds a half-parsed row.

export interface PackRow {
  id: string;
  domain: string;
  date: string;
  seed: number;
  status: string;
  palette_json: string;
  profile_json: string | null;
  failure_reason: string | null;
  total_cost_usd: number;
  created_at: string;
  completed_at: string | null;
  generation_started_at: string | null;
}

export interface CardRow {
  id: string;
  pack_id: string;
  slot: number;
  type: string;
  tier: string;
  finish: string;
  title: string;
  status: string;
  headline: string;
  items_json: string;
  note: string | null;
  sources_json: string;
  cost_usd: number;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export function rowToCard(row: CardRow): Card {
  return {
    id: row.id,
    packId: row.pack_id,
    slot: row.slot,
    type: row.type as CardType,
    tier: row.tier as Tier,
    finish: row.finish as Finish,
    title: row.title,
    status: row.status as CardStatus,
    headline: row.headline,
    items: parseJson<CardItem[]>(row.items_json, []),
    ...(row.note ? { note: row.note } : {}),
    sources: parseJson<CardSource[]>(row.sources_json, []),
    costUsd: row.cost_usd,
    createdAt: row.created_at,
    ...(row.completed_at ? { completedAt: row.completed_at } : {}),
  };
}

export function rowToPack(row: PackRow, cardRows: readonly CardRow[]): Pack {
  const profile = row.profile_json ? parseJson<CompanyProfile | null>(row.profile_json, null) : null;
  return {
    id: row.id,
    domain: row.domain,
    date: row.date,
    seed: row.seed,
    status: row.status as PackStatus,
    palette: parseJson<Palette>(row.palette_json, FALLBACK_PALETTE),
    ...(profile ? { profile } : {}),
    cards: [...cardRows].sort((a, b) => a.slot - b.slot).map(rowToCard),
    totalCostUsd: row.total_cost_usd,
    ...(row.failure_reason ? { failureReason: row.failure_reason } : {}),
    createdAt: row.created_at,
    ...(row.completed_at ? { completedAt: row.completed_at } : {}),
  };
}

export function rowToSummary(row: PackRow, cardRows: readonly CardRow[]): PackSummary {
  const profile = row.profile_json ? parseJson<CompanyProfile | null>(row.profile_json, null) : null;
  return {
    id: row.id,
    domain: row.domain,
    name: profile?.name || row.domain,
    date: row.date,
    seed: row.seed,
    status: row.status as PackStatus,
    palette: parseJson<Palette>(row.palette_json, FALLBACK_PALETTE),
    cards: [...cardRows]
      .sort((a, b) => a.slot - b.slot)
      .map((c) => ({
        slot: c.slot,
        type: c.type as CardType,
        tier: c.tier as Tier,
        finish: c.finish as Finish,
        title: c.title,
        status: c.status as CardStatus,
      })),
    createdAt: row.created_at,
  };
}

// A row we wrote should always parse. If it somehow does not, the visitor still
// gets a pack rather than a 500.
const FALLBACK_PALETTE: Palette = { primary: '#3355ff', secondary: '#2244cc', ink: 'light' };

export function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
