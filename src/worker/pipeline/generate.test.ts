import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardType, PackEvent } from '@shared/contract';
import { FakeD1, fakeExecutionContext } from '../testing/d1';
import { hashPalette } from '../lib/palette';
import { newId, nowIso, utcDate } from '../lib/ids';
import type { Env } from '../env';

// The generators and the profile step belong to another module; stubbing them
// is what makes this a test of the platform rather than of the cards.
const stub = vi.hoisted(() => ({
  profileFails: null as string | null,
  cardFails: new Set<string>(),
  cardCalls: [] as string[],
}));

vi.mock('../profile', () => {
  class ProfileError extends Error {
    constructor(public readonly reason: string) {
      super(reason);
    }
  }
  return {
    ProfileError,
    buildProfile: async (domain: string) => {
      if (stub.profileFails) throw new ProfileError(stub.profileFails);
      return {
        profile: {
          domain,
          name: 'Stripe',
          tagline: 'payments',
          category: 'payments api',
          audience: 'developers',
          competitors: [],
          keywords: ['payments'],
          isSaaS: true,
          social: {},
        },
        sources: [{ sku: 'web.scrape', costUsd: 0.004 }],
        modelCostUsd: 0.001,
        logoCandidates: [],
      };
    },
  };
});

vi.mock('../generators/index', async () => {
  const { CARD_TIER, CARD_TITLES } = await import('@shared/contract');
  const types = Object.keys(CARD_TITLES) as CardType[];
  const entries = types.map((type) => [
    type,
    {
      type,
      tier: CARD_TIER[type],
      applies: () => true,
      generate: async () => {
        stub.cardCalls.push(type);
        if (stub.cardFails.has(type)) throw new Error(`upstream 500 for ${type}`);
        return {
          headline: `${type} headline`,
          items: [{ title: 'a thing' }],
          note: 'do the thing',
          sources: [{ sku: 'reddit.search', costUsd: 0.01 }],
          modelCostUsd: 0.002,
        };
      },
    },
  ]);
  return { GENERATORS: Object.fromEntries(entries) };
});

const CARD_COST = 0.012;
const PROFILE_COST = 0.005;

let db: FakeD1;
let background: Array<() => Promise<void>>;

function env(overrides: Partial<Env> = {}): Env {
  return {
    DB: db.asD1(),
    ASSETS: { fetch: async () => new Response('shell') } as unknown as Fetcher,
    ANYAPI_API_KEY: 'k',
    OPENROUTER_API_KEY: 'k',
    PUBLIC_ORIGIN: 'https://getanyapi.com',
    ANYAPI_ORIGIN: 'https://api.getanyapi.com',
    OPENROUTER_MODEL: 'test/model',
    DAILY_SPEND_CAP_USD: '50',
    ...overrides,
  };
}

function seedPack(overrides: Partial<{ status: string; claimedAt: string | null }> = {}): string {
  const id = newId();
  db.packs.push({
    id,
    domain: 'stripe.com',
    date: utcDate(),
    seed: 4242,
    status: overrides.status ?? 'printing',
    palette_json: JSON.stringify(hashPalette('stripe.com')),
    profile_json: null,
    failure_reason: null,
    total_cost_usd: 0,
    created_at: nowIso(),
    completed_at: null,
    generation_started_at: overrides.claimedAt ?? null,
  });
  return id;
}

async function streamPack(id: string, overrides: Partial<Env> = {}): Promise<PackEvent[]> {
  const app = (await import('../index')).default;
  const { ctx, settled } = fakeExecutionContext();
  background.push(settled);
  const res = await app.fetch(
    new Request(`https://getanyapi.com/cards/api/packs/${id}/events`),
    env(overrides),
    ctx,
  );
  const text = await res.text();
  return text
    .split('\n\n')
    .filter((frame) => frame.startsWith('data: '))
    .map((frame) => JSON.parse(frame.slice('data: '.length)) as PackEvent);
}

beforeEach(() => {
  db = new FakeD1();
  background = [];
  stub.profileFails = null;
  stub.cardFails = new Set();
  stub.cardCalls = [];
  // The palette fetches a favicon; a dead network sends it to the domain hash.
  vi.stubGlobal('fetch', async () => new Response('no', { status: 404 }));
});

afterEach(async () => {
  await Promise.all(background.map((settle) => settle()));
  vi.unstubAllGlobals();
});

describe('generating a pack over the event stream', () => {
  it('prints the profile, then five cards, then the finished pack', async () => {
    const id = seedPack();
    const events = await streamPack(id);

    expect(events[0]).toMatchObject({ type: 'pack', pack: { status: 'printing', cards: [] } });
    expect(events[1]?.type).toBe('profile');
    const cards = events.filter((e) => e.type === 'card');
    expect(cards).toHaveLength(5);
    for (const event of cards) {
      if (event.type !== 'card') continue;
      expect(event.card.status).toBe('done');
      expect(event.card.costUsd).toBe(CARD_COST);
      expect(event.card.items).toHaveLength(1);
    }
    const last = events.at(-1);
    expect(last).toMatchObject({ type: 'pack', pack: { status: 'ready' } });
    if (last?.type !== 'pack') throw new Error('no final pack');
    expect(last.pack.cards).toHaveLength(5);
    expect(last.pack.cards.map((c) => c.slot)).toEqual([0, 1, 2, 3, 4]);
  });

  it('bills every card and the profile to the pack and the day', async () => {
    const id = seedPack();
    await streamPack(id);
    const expected = PROFILE_COST + 5 * CARD_COST;
    expect(db.packs[0]?.total_cost_usd).toBeCloseTo(expected, 6);
    expect(db.spend.get(utcDate())?.spent_usd).toBeCloseTo(expected, 6);
  });

  it('finishes the other cards when one generator throws', async () => {
    stub.cardFails = new Set(['subreddits', 'x_openings', 'search_questions', 'competitor_ads', 'hn_mentions']);
    const id = seedPack();
    const events = await streamPack(id);
    const cards = events.filter((e) => e.type === 'card');
    expect(cards).toHaveLength(5);
    const failed = cards.filter((e) => e.type === 'card' && e.card.status === 'failed');
    expect(failed.length).toBeGreaterThan(0);
    for (const event of failed) {
      if (event.type !== 'card') continue;
      // A failed card still has its face, and never carries the upstream text.
      expect(event.card.headline).toBe('');
      expect(event.card.note).toBe('This card could not be printed today.');
      expect(event.card.title).not.toBe('');
    }
    // The pack is only failed when the profile failed.
    expect(events.at(-1)).toMatchObject({ type: 'pack', pack: { status: 'ready' } });
  });

  it('fails the pack and remembers the domain when the site cannot be read', async () => {
    stub.profileFails = 'That site would not load.';
    const id = seedPack();
    const events = await streamPack(id);
    expect(events[1]).toEqual({ type: 'failed', reason: 'That site would not load.' });
    expect(events.at(-1)).toMatchObject({ type: 'pack', pack: { status: 'failed' } });
    expect(db.failures.get(`stripe.com|${utcDate()}`)).toBe('That site would not load.');
    expect(stub.cardCalls).toEqual([]);
  });

  it('skips every card once the day is spent, without paying for one', async () => {
    db.spend.set(utcDate(), { date: utcDate(), spent_usd: 50, packs: 1 });
    const id = seedPack();
    const events = await streamPack(id);
    const cards = events.filter((e) => e.type === 'card');
    expect(cards).toHaveLength(5);
    for (const event of cards) {
      if (event.type !== 'card') continue;
      expect(event.card.status).toBe('failed');
      expect(event.card.note).toBe("The day's budget ran out before this card was printed.");
    }
    expect(stub.cardCalls).toEqual([]);
    expect(db.spend.get(utcDate())?.spent_usd).toBe(50 + PROFILE_COST);
  });

  it('replays a finished pack and closes without generating again', async () => {
    const id = seedPack();
    await streamPack(id);
    stub.cardCalls = [];
    const again = await streamPack(id);
    expect(again).toHaveLength(1);
    expect(again[0]).toMatchObject({ type: 'pack', pack: { status: 'ready' } });
    expect(stub.cardCalls).toEqual([]);
  });

  it('regenerates only what is still pending after a stale claim', async () => {
    const sixMinutesAgo = new Date(Date.now() - 6 * 60 * 1000).toISOString();
    const id = seedPack({ claimedAt: sixMinutesAgo });
    const pack = db.packs[0];
    if (pack) pack.profile_json = JSON.stringify({ domain: 'stripe.com', name: 'Stripe' });
    db.cards.push(
      cardRow(id, 0, 'subreddits', 'done'),
      cardRow(id, 1, 'x_openings', 'pending'),
    );
    const events = await streamPack(id);
    expect(stub.cardCalls).toEqual(['x_openings']);
    expect(events.filter((e) => e.type === 'card')).toHaveLength(1);
    expect(events.at(-1)).toMatchObject({ type: 'pack', pack: { status: 'ready' } });
  });

  it('lets a second viewer tail the pack the first one is generating', async () => {
    const id = seedPack();
    const first = streamPack(id);
    const second = await streamPack(id);
    await first;
    // The tail never calls a generator; it reads the rows the first one wrote.
    expect(stub.cardCalls).toHaveLength(5);
    expect(second.at(-1)).toMatchObject({ type: 'pack', pack: { status: 'ready' } });
    expect(second.filter((e) => e.type === 'card').length).toBeGreaterThan(0);
  }, 20000);
});

function cardRow(packId: string, slot: number, type: string, status: string) {
  return {
    id: newId(),
    pack_id: packId,
    slot,
    type,
    tier: 'common',
    finish: 'matte',
    title: type,
    status,
    headline: status === 'done' ? 'already printed' : '',
    items_json: '[]',
    note: null,
    sources_json: '[]',
    cost_usd: 0,
    created_at: nowIso(),
    started_at: null,
    completed_at: null,
  };
}
