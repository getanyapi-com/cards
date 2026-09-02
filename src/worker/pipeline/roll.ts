import {
  CARDS_PER_PACK,
  CARD_TIER,
  CARD_TITLES,
  TIER_ORDER,
  type CardType,
  type Finish,
  type Tier,
} from '@shared/contract';

// Opening the same pack twice has to deal the same five cards, so every random
// choice here comes from the pack's stored seed and nothing else.

export interface RolledCard {
  slot: number;
  type: CardType;
  tier: Tier;
  finish: Finish;
  title: string;
}

const FINISH_ORDER: readonly Finish[] = ['matte', 'foil', 'holo', 'prism'];
const BASE_FINISH: Record<Tier, Finish> = {
  common: 'matte',
  uncommon: 'foil',
  rare: 'holo',
  ultra: 'prism',
};

const SHINY_ODDS = 1 / 8;
const ULTRA_ODDS = 1 / 20;
const RARE_ODDS_IN_LAST_SLOT = 1 / 3;

// `available` is the set of card types whose generator says it can build
// something for this company. Rolling only among those is why a card is never
// dealt empty.
export function rollPack(seed: number, available: readonly CardType[]): RolledCard[] {
  if (available.length === 0) return [];
  const rng = mulberry32(seed);
  const used = new Set<CardType>();
  const cards: RolledCard[] = [];

  for (let slot = 0; slot < CARDS_PER_PACK; slot += 1) {
    const wanted = rollTier(slot, rng);
    const type = pickType(rng, wanted, available, used);
    if (!type) continue;
    used.add(type);
    const tier = CARD_TIER[type];
    cards.push({
      slot,
      type,
      tier,
      finish: rollFinish(tier, rng),
      title: CARD_TITLES[type],
    });
  }
  return cards;
}

function rollTier(slot: number, rng: () => number): Tier {
  if (slot < 2) return 'common';
  if (slot === 2) return rng() < 0.6 ? 'common' : 'uncommon';
  if (slot === 3) return rng() < 0.7 ? 'uncommon' : 'rare';
  if (rng() < ULTRA_ODDS) return 'ultra';
  return rng() < RARE_ODDS_IN_LAST_SLOT ? 'rare' : 'uncommon';
}

// A tier with nothing left to give steps down rather than printing a blank
// slot. Only when every tier is exhausted does a pack repeat a card type.
function pickType(
  rng: () => number,
  wanted: Tier,
  available: readonly CardType[],
  used: ReadonlySet<CardType>,
): CardType | null {
  const start = TIER_ORDER.indexOf(wanted);
  for (const allowRepeat of [false, true]) {
    for (let i = start; i >= 0; i -= 1) {
      const tier = TIER_ORDER[i];
      const candidates = available.filter(
        (type) => CARD_TIER[type] === tier && (allowRepeat || !used.has(type)),
      );
      if (candidates.length === 0) continue;
      const picked = candidates[Math.floor(rng() * candidates.length)];
      if (picked) return picked;
    }
  }
  return null;
}

function rollFinish(tier: Tier, rng: () => number): Finish {
  const base = FINISH_ORDER.indexOf(BASE_FINISH[tier]);
  const shiny = rng() < SHINY_ODDS ? 1 : 0;
  return FINISH_ORDER[Math.min(base + shiny, FINISH_ORDER.length - 1)] ?? 'matte';
}

// Small, fast, and stable across runtimes; the seed is a 32-bit integer.
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
