import { Hono } from 'hono';
import type { OpenPackRequest, OpenPackResponse, Pack } from '@shared/contract';
import type { Env } from '../env';
import { getDomainFailure } from '../db/failures';
import { getPackForDay, insertPack } from '../db/packs';
import { countPack, getSpendDay } from '../db/spend';
import { loadPack, loadPackFromRow } from '../db/view';
import { normalizeDomain } from '../lib/domain';
import { newId, nowIso, randomSeed, utcDate } from '../lib/ids';
import { createLog } from '../lib/log';
import { hashPalette } from '../lib/palette';
import { isOpen, parseCapUsd } from '../lib/spend';
import { verifyTurnstile } from '../lib/turnstile';

export const packsRoutes = new Hono<{ Bindings: Env }>();

const BAD_DOMAIN = 'That does not look like a company domain. Try something like stripe.com.';
const CLOSED = "Today's packs are gone. Back at midnight UTC.";
const CHALLENGE_FAILED = 'That check did not pass. Reload the page and try again.';

packsRoutes.post('/packs', async (c) => {
  const log = createLog({ route: 'open-pack' });
  const body = await c.req.json<OpenPackRequest>().catch(() => null);
  const domain = normalizeDomain(body?.domain ?? '');
  if (!domain) return c.json({ error: BAD_DOMAIN }, 400);

  const date = utcDate();
  const db = c.env.DB;

  // One pack per domain per UTC day. Everyone who types it after the first
  // visitor gets that same pack rather than a second bill.
  const existing = await getPackForDay(db, domain, date);
  if (existing) {
    const response: OpenPackResponse = { pack: await loadPackFromRow(db, existing), created: false };
    return c.json(response);
  }

  const secret = c.env.TURNSTILE_SECRET ?? '';
  if (secret) {
    const passed = await verifyTurnstile(secret, body?.turnstileToken ?? '', c.req.header('cf-connecting-ip'));
    if (!passed) return c.json({ error: CHALLENGE_FAILED }, 403);
  }

  const cachedFailure = await getDomainFailure(db, domain, date);
  if (cachedFailure) return c.json({ error: cachedFailure }, 422);

  const capUsd = parseCapUsd(c.env.DAILY_SPEND_CAP_USD);
  const spend = await getSpendDay(db, date);
  if (!isOpen(spend.spent_usd, capUsd)) return c.json({ error: CLOSED }, 503);

  const id = newId();
  const seed = randomSeed();
  // Hash colors now so the pack has a face while it prints; the profile step
  // replaces them with the real logo colors.
  const palette = hashPalette(domain);
  const createdAt = nowIso();
  const won = await insertPack(db, { id, domain, date, seed, paletteJson: JSON.stringify(palette), createdAt });
  if (!won) {
    // Someone else inserted the same (domain, date) between our read and write.
    const theirs = await getPackForDay(db, domain, date);
    if (!theirs) return c.json({ error: 'That pack could not be opened. Try again.' }, 500);
    const response: OpenPackResponse = { pack: await loadPackFromRow(db, theirs), created: false };
    return c.json(response);
  }
  await countPack(db, date);
  log('pack created', { packId: id, domain, seed });

  // Cards are rolled once the profile exists, so a printing pack has none yet.
  const pack: Pack = {
    id,
    domain,
    date,
    seed,
    status: 'printing',
    palette,
    cards: [],
    totalCostUsd: 0,
    createdAt,
  };
  const response: OpenPackResponse = { pack, created: true };
  return c.json(response);
});

packsRoutes.get('/packs/:id', async (c) => {
  const pack = await loadPack(c.env.DB, c.req.param('id'));
  if (!pack) return c.json({ error: 'That pack is not here.' }, 404);
  return c.json(pack);
});
