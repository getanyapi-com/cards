import { Hono } from 'hono';
import type { Env } from '../env';
import { listDomainPacks } from '../db/packs';
import { normalizeDomain } from '../lib/domain';

// Serves a pack's logo same-origin. The favicon service the palette read it
// from sends no CORS headers, so the browser could not paint it onto the pack
// canvas directly; this route only ever fetches the URL a pack already stored.
export const logoRoutes = new Hono<{ Bindings: Env }>();

logoRoutes.get('/logo/:domain', async (c) => {
  const domain = normalizeDomain(c.req.param('domain'));
  if (!domain) return c.json({ error: 'That does not look like a company domain.' }, 400);
  const rows = await listDomainPacks(c.env.DB, domain);
  const logoUrl = rows
    .map((row) => (JSON.parse(row.palette_json) as { logoUrl?: string }).logoUrl)
    .find((url): url is string => typeof url === 'string');
  if (!logoUrl) return c.json({ error: 'No logo for this domain.' }, 404);
  const upstream = await fetch(logoUrl, { cf: { cacheTtl: 86400, cacheEverything: true } });
  if (!upstream.ok) return c.json({ error: 'The logo could not be fetched.' }, 502);
  return new Response(upstream.body, {
    headers: {
      'content-type': upstream.headers.get('content-type') ?? 'image/png',
      'cache-control': 'public, max-age=86400',
    },
  });
});
