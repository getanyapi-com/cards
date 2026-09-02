import type { CardRow, PackRow } from '../db/rows';

// A hand-rolled stand-in for D1, used only by tests. It recognises the exact
// statements the Worker issues and throws on anything else, so a new query can
// never pass a test by being silently ignored.
// (@cloudflare/vitest-pool-workers would give the real thing, but installing it
// downgrades wrangler and zod for the whole repo, so it is not used here.)

export interface SpendRow {
  date: string;
  spent_usd: number;
  packs: number;
}

export class FakeD1 {
  packs: PackRow[] = [];
  cards: CardRow[] = [];
  spend = new Map<string, SpendRow>();
  failures = new Map<string, string>();

  prepare(sql: string): FakeStatement {
    return new FakeStatement(this, sql, []);
  }

  async batch(statements: FakeStatement[]): Promise<unknown[]> {
    const out: unknown[] = [];
    for (const stmt of statements) out.push(await stmt.run());
    return out;
  }

  asD1(): D1Database {
    return this as unknown as D1Database;
  }
}

export class FakeStatement {
  constructor(
    private readonly db: FakeD1,
    private readonly sql: string,
    private readonly args: unknown[],
  ) {}

  bind(...args: unknown[]): FakeStatement {
    return new FakeStatement(this.db, this.sql, args);
  }

  async first<T>(): Promise<T | null> {
    const rows = this.select();
    return (rows[0] as T | undefined) ?? null;
  }

  async all<T>(): Promise<{ results: T[] }> {
    return { results: this.select() as T[] };
  }

  async run(): Promise<{ meta: { changes: number } }> {
    return { meta: { changes: this.mutate() } };
  }

  private select(): unknown[] {
    const { sql, args, db } = this;
    if (sql.includes('FROM packs WHERE domain = ? AND date = ?')) {
      return db.packs.filter((p) => p.domain === args[0] && p.date === args[1]);
    }
    if (sql.includes('FROM packs WHERE id = ?')) return db.packs.filter((p) => p.id === args[0]);
    if (sql.includes("FROM packs WHERE status != 'failed'")) {
      return [...db.packs]
        .filter((p) => p.status !== 'failed')
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, Number(args[0]));
    }
    if (sql.includes('FROM packs WHERE domain = ? ORDER BY date DESC')) {
      return db.packs.filter((p) => p.domain === args[0]).sort((a, b) => b.date.localeCompare(a.date));
    }
    if (sql.includes('FROM cards WHERE pack_id = ?')) {
      return db.cards.filter((c) => c.pack_id === args[0]).sort((a, b) => a.slot - b.slot);
    }
    if (sql.includes('FROM cards WHERE pack_id IN')) {
      return db.cards.filter((c) => args.includes(c.pack_id)).sort((a, b) => a.slot - b.slot);
    }
    if (sql.includes('FROM cards WHERE id = ?')) return db.cards.filter((c) => c.id === args[0]);
    if (sql.includes('FROM spend_days WHERE date = ?')) {
      const row = db.spend.get(String(args[0]));
      return row ? [row] : [];
    }
    if (sql.includes('FROM domain_failures')) {
      const reason = db.failures.get(`${String(args[0])}|${String(args[1])}`);
      return reason ? [{ reason }] : [];
    }
    throw new Error(`FakeD1: unhandled select ${sql}`);
  }

  private mutate(): number {
    const { sql, args, db } = this;
    if (sql.includes('INSERT OR IGNORE INTO packs')) {
      const [id, domain, date, seed, palette_json, created_at] = args as [string, string, string, number, string, string];
      if (db.packs.some((p) => p.domain === domain && p.date === date)) return 0;
      db.packs.push({
        id,
        domain,
        date,
        seed,
        status: 'printing',
        palette_json,
        profile_json: null,
        failure_reason: null,
        total_cost_usd: 0,
        created_at,
        completed_at: null,
        generation_started_at: null,
      });
      return 1;
    }
    if (sql.includes('INSERT INTO spend_days')) {
      const date = String(args[0]);
      const row = db.spend.get(date) ?? { date, spent_usd: 0, packs: 0 };
      if (sql.includes('packs = packs + 1')) row.packs += 1;
      else row.spent_usd += Number(args[1]);
      db.spend.set(date, row);
      return 1;
    }
    if (sql.includes('INSERT OR IGNORE INTO cards')) {
      const [id, pack_id, slot, type, tier, finish, title, created_at] = args as
        [string, string, number, string, string, string, string, string];
      if (db.cards.some((c) => c.pack_id === pack_id && c.slot === slot)) return 0;
      db.cards.push({
        id,
        pack_id,
        slot,
        type,
        tier,
        finish,
        title,
        status: 'pending',
        headline: '',
        items_json: '[]',
        note: null,
        sources_json: '[]',
        cost_usd: 0,
        created_at,
        started_at: null,
        completed_at: null,
      });
      return 1;
    }
    if (sql.includes('INSERT INTO domain_failures')) {
      db.failures.set(`${String(args[0])}|${String(args[1])}`, String(args[2]));
      return 1;
    }
    if (sql.includes('UPDATE packs SET profile_json')) {
      return this.patchPack(String(args[2]), (p) => {
        p.profile_json = String(args[0]);
        p.palette_json = String(args[1]);
      });
    }
    if (sql.includes("UPDATE packs SET status = 'failed'")) {
      return this.patchPack(String(args[2]), (p) => {
        p.status = 'failed';
        p.failure_reason = String(args[0]);
        p.completed_at = String(args[1]);
      });
    }
    if (sql.includes("UPDATE packs SET status = 'ready'")) {
      return this.patchPack(String(args[1]), (p) => {
        p.status = 'ready';
        p.completed_at = String(args[0]);
      });
    }
    if (sql.includes('UPDATE packs SET total_cost_usd')) {
      return this.patchPack(String(args[1]), (p) => {
        p.total_cost_usd += Number(args[0]);
      });
    }
    if (sql.includes("UPDATE cards SET status = 'generating'")) {
      return this.patchCard(String(args[1]), (c) => {
        c.status = 'generating';
        c.started_at = String(args[0]);
      });
    }
    if (sql.includes("UPDATE cards SET status = 'done'")) {
      return this.patchCard(String(args[6]), (c) => {
        c.status = 'done';
        c.headline = String(args[0]);
        c.items_json = String(args[1]);
        c.note = args[2] === null ? null : String(args[2]);
        c.sources_json = String(args[3]);
        c.cost_usd = Number(args[4]);
        c.completed_at = String(args[5]);
      });
    }
    if (sql.includes("UPDATE cards SET status = 'failed'")) {
      return this.patchCard(String(args[2]), (c) => {
        c.status = 'failed';
        c.headline = '';
        c.note = String(args[0]);
        c.completed_at = String(args[1]);
      });
    }
    if (sql.includes('UPDATE packs SET generation_started_at')) {
      const [now, id, staleBefore] = args as [string, string, string];
      const pack = db.packs.find((p) => p.id === id && p.status === 'printing');
      if (!pack) return 0;
      if (pack.generation_started_at !== null && pack.generation_started_at >= staleBefore) return 0;
      pack.generation_started_at = now;
      return 1;
    }
    throw new Error(`FakeD1: unhandled mutation ${sql}`);
  }

  private patchPack(id: string, apply: (row: PackRow) => void): number {
    const row = this.db.packs.find((p) => p.id === id);
    if (!row) return 0;
    apply(row);
    return 1;
  }

  private patchCard(id: string, apply: (row: CardRow) => void): number {
    const row = this.db.cards.find((c) => c.id === id);
    if (!row) return 0;
    apply(row);
    return 1;
  }
}

export function fakeExecutionContext(): { ctx: ExecutionContext; settled: () => Promise<void> } {
  const pending: Promise<unknown>[] = [];
  const ctx = {
    waitUntil: (promise: Promise<unknown>) => {
      pending.push(promise);
    },
    passThroughOnException: () => undefined,
    props: {},
  } as unknown as ExecutionContext;
  return { ctx, settled: async () => void (await Promise.allSettled(pending)) };
}
