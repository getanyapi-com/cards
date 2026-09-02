export interface SpendDay {
  date: string;
  spent_usd: number;
  packs: number;
}

export async function getSpendDay(db: D1Database, date: string): Promise<SpendDay> {
  const row = await db
    .prepare('SELECT date, spent_usd, packs FROM spend_days WHERE date = ?')
    .bind(date)
    .first<SpendDay>();
  return row ?? { date, spent_usd: 0, packs: 0 };
}

// Every mutation below is one statement. Reading a total and writing it back
// would lose a card's cost whenever two cards finish together.
export async function countPack(db: D1Database, date: string): Promise<void> {
  await db
    .prepare(
      `INSERT INTO spend_days (date, spent_usd, packs) VALUES (?, 0, 1)
       ON CONFLICT (date) DO UPDATE SET packs = packs + 1`,
    )
    .bind(date)
    .run();
}

export async function addSpend(db: D1Database, date: string, usd: number): Promise<void> {
  if (usd <= 0) return;
  await db
    .prepare(
      `INSERT INTO spend_days (date, spent_usd, packs) VALUES (?, ?, 0)
       ON CONFLICT (date) DO UPDATE SET spent_usd = spent_usd + excluded.spent_usd`,
    )
    .bind(date, usd)
    .run();
}
