import { Hono } from 'hono';
import type { DomainResponse, RecentResponse, StatusResponse } from '@shared/contract';
import type { Env } from '../env';
import { listDomainPacks, listRecentPacks } from '../db/packs';
import { getSpendDay } from '../db/spend';
import { loadPackFromRow, loadSummaries } from '../db/view';
import { normalizeDomain } from '../lib/domain';
import { utcDate } from '../lib/ids';
import { isOpen, parseCapUsd } from '../lib/spend';

// The read-only surfaces: one domain's shelf, the newest packs, and whether the
// shop is still open today.
export const browseRoutes = new Hono<{ Bindings: Env }>();

const RECENT_DEFAULT = 24;
const RECENT_MAX = 60;

browseRoutes.get('/domains/:domain', async (c) => {
  const domain = normalizeDomain(c.req.param('domain'));
  if (!domain) return c.json({ error: 'That does not look like a company domain.' }, 400);
  const db = c.env.DB;
  const date = utcDate();
  const rows = await listDomainPacks(db, domain);
  const todayRow = rows.find((row) => row.date === date);
  const history = rows.filter((row) => row.date !== date);
  const response: DomainResponse = {
    domain,
    ...(todayRow ? { today: await loadPackFromRow(db, todayRow) } : {}),
    history: await loadSummaries(db, history),
  };
  return c.json(response);
});

browseRoutes.get('/recent', async (c) => {
  const asked = Number.parseInt(c.req.query('limit') ?? '', 10);
  const limit = Number.isFinite(asked) ? Math.min(Math.max(asked, 1), RECENT_MAX) : RECENT_DEFAULT;
  const rows = await listRecentPacks(c.env.DB, limit);
  const response: RecentResponse = { packs: await loadSummaries(c.env.DB, rows) };
  return c.json(response);
});

browseRoutes.get('/status', async (c) => {
  const capUsd = parseCapUsd(c.env.DAILY_SPEND_CAP_USD);
  const spend = await getSpendDay(c.env.DB, utcDate());
  const response: StatusResponse = {
    open: isOpen(spend.spent_usd, capUsd),
    spentTodayUsd: spend.spent_usd,
    capUsd,
    packsToday: spend.packs,
  };
  return c.json(response);
});
