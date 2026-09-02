import type { CardSource } from '@shared/contract';

// The daily cap comes from an env string. An unreadable value closes the shop
// rather than opening it, because the failure mode on money should be "no pack"
// and not "unbounded spend".
export function parseCapUsd(raw: string | undefined): number {
  const n = Number.parseFloat(raw ?? '');
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function isOpen(spentUsd: number, capUsd: number): boolean {
  return spentUsd < capUsd;
}

// A card's price is every paid AnyAPI call plus the model tokens it took to
// write the card. Rounded to a hundredth of a cent so repeated adding does not
// accumulate float noise in the ledger.
export function cardCostUsd(modelCostUsd: number, sources: readonly CardSource[]): number {
  const data = sources.reduce((sum, s) => sum + (Number.isFinite(s.costUsd) ? s.costUsd : 0), 0);
  const model = Number.isFinite(modelCostUsd) ? modelCostUsd : 0;
  return roundUsd(data + model);
}

export function roundUsd(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}
