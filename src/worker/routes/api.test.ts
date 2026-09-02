import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DomainResponse, OpenPackResponse, Pack, RecentResponse, StatusResponse } from '@shared/contract';
import app from '../index';
import type { Env } from '../env';
import { hashPalette } from '../lib/palette';
import { utcDate } from '../lib/ids';
import { FakeD1, fakeExecutionContext } from '../testing/d1';

let db: FakeD1;
let assetRequests: string[];
let background: Array<() => Promise<void>>;

function env(overrides: Partial<Env> = {}): Env {
  return {
    DB: db.asD1(),
    ASSETS: {
      fetch: async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        assetRequests.push(new URL(url).pathname);
        return new Response('app shell', { status: 200 });
      },
    } as unknown as Fetcher,
    ANYAPI_API_KEY: 'test-key',
    OPENROUTER_API_KEY: 'test-key',
    PUBLIC_ORIGIN: 'https://getanyapi.com',
    ANYAPI_ORIGIN: 'https://api.getanyapi.com',
    OPENROUTER_MODEL: 'test/model',
    DAILY_SPEND_CAP_USD: '50',
    ...overrides,
  };
}

// The stream route hands its work to waitUntil and writes into the response
// body, so the caller must be free to read while that work is still running.
async function call(path: string, init?: RequestInit, overrides: Partial<Env> = {}): Promise<Response> {
  const { ctx, settled } = fakeExecutionContext();
  background.push(settled);
  return app.fetch(new Request(`https://getanyapi.com${path}`, init), env(overrides), ctx);
}

function openPack(domain: string, overrides: Partial<Env> = {}): Promise<Response> {
  return call('/cards/api/packs', { method: 'POST', body: JSON.stringify({ domain }) }, overrides);
}

beforeEach(() => {
  db = new FakeD1();
  assetRequests = [];
  background = [];
});

afterEach(async () => {
  await Promise.all(background.map((settled) => settled()));
});

describe('POST /cards/api/packs', () => {
  it('opens a pack for a normalized domain', async () => {
    const res = await openPack('https://www.Stripe.com/pricing');
    expect(res.status).toBe(200);
    const body = (await res.json()) as OpenPackResponse;
    expect(body.created).toBe(true);
    expect(body.pack.domain).toBe('stripe.com');
    expect(body.pack.status).toBe('printing');
    // Cards are rolled after the profile exists, so a fresh pack has none.
    expect(body.pack.cards).toEqual([]);
    expect(body.pack.date).toBe(utcDate());
    expect(body.pack.palette).toEqual(hashPalette('stripe.com'));
    expect(Number.isInteger(body.pack.seed)).toBe(true);
    expect(db.spend.get(utcDate())?.packs).toBe(1);
  });

  it("returns today's pack instead of printing a second one", async () => {
    const first = (await (await openPack('stripe.com')).json()) as OpenPackResponse;
    const second = (await (await openPack('www.stripe.com')).json()) as OpenPackResponse;
    expect(second.created).toBe(false);
    expect(second.pack.id).toBe(first.pack.id);
    expect(db.packs).toHaveLength(1);
    expect(db.spend.get(utcDate())?.packs).toBe(1);
  });

  it('rejects anything that is not a company domain', async () => {
    const res = await openPack('localhost');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: 'That does not look like a company domain. Try something like stripe.com.',
    });
  });

  it('repeats a cached failure without paying for the domain again', async () => {
    db.failures.set(`stripe.com|${utcDate()}`, 'That site would not load.');
    const res = await openPack('stripe.com');
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: 'That site would not load.' });
    expect(db.packs).toHaveLength(0);
  });

  it('closes for the day once the cap is reached', async () => {
    db.spend.set(utcDate(), { date: utcDate(), spent_usd: 50, packs: 9 });
    const res = await openPack('stripe.com');
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "Today's packs are gone. Back at midnight UTC." });
    expect(db.packs).toHaveLength(0);
  });

  it('demands a passing Turnstile token when a secret is configured', async () => {
    const res = await openPack('stripe.com', { TURNSTILE_SECRET: 'secret' });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'That check did not pass. Reload the page and try again.' });
    expect(db.packs).toHaveLength(0);
  });
});

describe('reads', () => {
  it('serves a pack by id, with or without the /cards prefix', async () => {
    const opened = (await (await openPack('stripe.com')).json()) as OpenPackResponse;
    const prefixed = (await (await call(`/cards/api/packs/${opened.pack.id}`)).json()) as Pack;
    const bare = (await (await call(`/api/packs/${opened.pack.id}`)).json()) as Pack;
    expect(prefixed.id).toBe(opened.pack.id);
    expect(bare).toEqual(prefixed);
  });

  it('404s a pack that is not here', async () => {
    const res = await call('/cards/api/packs/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'That pack is not here.' });
  });

  it('reports the day against the cap', async () => {
    await openPack('stripe.com');
    const body = (await (await call('/cards/api/status')).json()) as StatusResponse;
    expect(body).toEqual({ open: true, spentTodayUsd: 0, capUsd: 50, packsToday: 1 });
  });

  it('lists the newest packs', async () => {
    await openPack('stripe.com');
    await openPack('vercel.com');
    const body = (await (await call('/cards/api/recent?limit=1')).json()) as RecentResponse;
    expect(body.packs).toHaveLength(1);
    expect(body.packs[0]?.name).toBe(body.packs[0]?.domain);
  });

  it("shows a domain's shelf", async () => {
    const opened = (await (await openPack('stripe.com')).json()) as OpenPackResponse;
    const body = (await (await call('/cards/api/domains/stripe.com')).json()) as DomainResponse;
    expect(body.domain).toBe('stripe.com');
    expect(body.today?.id).toBe(opened.pack.id);
    expect(body.history).toEqual([]);
  });

  it('answers an unknown API path with JSON, not the app shell', async () => {
    const res = await call('/cards/api/nothing');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'No such endpoint.' });
    expect(assetRequests).toEqual([]);
  });
});

describe('the pack stream', () => {
  it('replays the current state and closes when the pack is finished', async () => {
    const opened = (await (await openPack('stripe.com')).json()) as OpenPackResponse;
    const pack = db.packs[0];
    if (pack) pack.status = 'ready';
    const res = await call(`/cards/api/packs/${opened.pack.id}/events`);
    expect(res.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
    const frames = (await res.text()).trim().split('\n\n');
    expect(frames).toHaveLength(1);
    const event = JSON.parse(frames[0]?.slice('data: '.length) ?? '{}') as { type: string; pack: Pack };
    expect(event.type).toBe('pack');
    expect(event.pack.id).toBe(opened.pack.id);
    expect(event.pack.status).toBe('ready');
  });

  it('404s a stream for a pack that is not here', async () => {
    const res = await call('/cards/api/packs/nope/events');
    expect(res.status).toBe(404);
  });
});

describe('assets', () => {
  it('strips the /cards prefix before asking the asset server', async () => {
    await call('/cards/assets/app.js');
    expect(assetRequests).toEqual(['/assets/app.js']);
  });

  it('serves the app shell at the mount point and below it', async () => {
    await call('/cards');
    await call('/cards/stripe.com');
    expect(assetRequests).toEqual(['/', '/stripe.com']);
  });

  it('passes a request that never had the prefix straight through', async () => {
    await call('/favicon.ico');
    expect(assetRequests).toEqual(['/favicon.ico']);
  });
});
