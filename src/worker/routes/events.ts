import { Hono } from 'hono';
import type { PackEvent } from '@shared/contract';
import type { Env } from '../env';
import { listCards } from '../db/cards';
import { claimPack, getPack } from '../db/packs';
import { rowToCard, rowToPack } from '../db/rows';
import { loadPackFromRow } from '../db/view';
import { createLog, type Log } from '../lib/log';
import { parseCapUsd } from '../lib/spend';
import { SSE_HEADERS, SSE_KEEPALIVE, frameSse, writeWithin } from '../lib/sse';
import { generatePack } from '../pipeline/generate';
import { clientsFor } from './deps';

export const eventsRoutes = new Hono<{ Bindings: Env }>();

// A claim this old means the request that took it died mid-pack.
const STALE_CLAIM_MS = 5 * 60 * 1000;
const TAIL_POLL_MS = 1000;
const TAIL_TIMEOUT_MS = 5 * 60 * 1000;

// Generous for a live client on a slow link, short next to a card's print time.
const WRITE_TIMEOUT_MS = 5000;

eventsRoutes.get('/packs/:id/events', async (c) => {
  const id = c.req.param('id');
  const db = c.env.DB;
  const row = await getPack(db, id);
  if (!row) return c.json({ error: 'That pack is not here.' }, 404);

  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const log = createLog({ route: 'pack-events', packId: id });
  let clientGone = false;

  // A disconnected client must not stop generation, so a failed write only
  // silences the stream; the work keeps running under waitUntil.
  c.req.raw.signal.addEventListener('abort', () => {
    clientGone = true;
  });
  const write = async (chunk: string): Promise<void> => {
    if (clientGone) return;
    const landed = await writeWithin(writer, encoder.encode(chunk), WRITE_TIMEOUT_MS);
    if (!landed) clientGone = true;
  };
  const emit = (event: PackEvent): Promise<void> => write(frameSse(event));

  const work = (async () => {
    try {
      const initial = await loadPackFromRow(db, row);
      await emit({ type: 'pack', pack: initial });
      if (row.status !== 'printing') return;

      const now = new Date();
      const staleBefore = new Date(now.getTime() - STALE_CLAIM_MS).toISOString();
      const abandoned = row.generation_started_at !== null;
      const claimed = await claimPack(db, id, now.toISOString(), staleBefore);
      if (claimed) {
        // Re-read: the profile may have landed between our first read and the
        // claim, and a stale re-claim must not redo finished work.
        const fresh = (await getPack(db, id)) ?? row;
        const { anyapi, llm } = clientsFor(c.env);
        log('generating', { domain: row.domain, reclaim: abandoned });
        await generatePack(
          { db, anyapi, llm, log, capUsd: parseCapUsd(c.env.DAILY_SPEND_CAP_USD), emit },
          fresh,
        );
      } else {
        const alreadySent = initial.cards
          .filter((card) => card.status === 'done' || card.status === 'failed')
          .map((card) => card.id);
        await tailPack(db, id, alreadySent, emit, write, log);
      }
    } catch (err) {
      log('stream failed', { error: err instanceof Error ? err.message : String(err) });
    } finally {
      clientGone = true;
      await writer.close().catch(() => undefined);
    }
  })();
  c.executionCtx.waitUntil(work);

  return new Response(readable, { headers: SSE_HEADERS });
});

// A second viewer, or a reconnect, watches the rows the generating request
// writes. Polling is enough: a pack has five cards and takes seconds.
async function tailPack(
  db: D1Database,
  id: string,
  alreadySent: readonly string[],
  emit: (event: PackEvent) => Promise<void>,
  write: (chunk: string) => Promise<void>,
  log: Log,
): Promise<void> {
  const seen = new Set<string>(alreadySent);
  const deadline = Date.now() + TAIL_TIMEOUT_MS;
  while (Date.now() < deadline) {
    await sleep(TAIL_POLL_MS);
    const current = await getPack(db, id);
    if (!current) return;
    const cards = await listCards(db, id);
    let sent = false;
    for (const card of cards) {
      if (card.status !== 'done' && card.status !== 'failed') continue;
      if (seen.has(card.id)) continue;
      seen.add(card.id);
      await emit({ type: 'card', card: rowToCard(card) });
      sent = true;
    }
    if (current.status !== 'printing') {
      await emit({ type: 'pack', pack: rowToPack(current, cards) });
      return;
    }
    if (!sent) await write(SSE_KEEPALIVE);
  }
  log('tail timed out');
  const final = await getPack(db, id);
  if (final) await emit({ type: 'pack', pack: rowToPack(final, await listCards(db, id)) });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
