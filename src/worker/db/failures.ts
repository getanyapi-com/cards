// A domain that cannot be read costs money to discover. Remembering that for
// the rest of the UTC day means a typo or a dead site is paid for once.

export async function getDomainFailure(
  db: D1Database,
  domain: string,
  date: string,
): Promise<string | null> {
  const row = await db
    .prepare('SELECT reason FROM domain_failures WHERE domain = ? AND date = ?')
    .bind(domain, date)
    .first<{ reason: string }>();
  return row?.reason ?? null;
}

export async function recordDomainFailure(
  db: D1Database,
  domain: string,
  date: string,
  reason: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO domain_failures (domain, date, reason) VALUES (?, ?, ?)
       ON CONFLICT (domain, date) DO UPDATE SET reason = excluded.reason`,
    )
    .bind(domain, date, reason)
    .run();
}
