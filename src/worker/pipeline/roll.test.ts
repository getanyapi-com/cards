import { describe, expect, it } from 'vitest';
import { CARDS_PER_PACK, CARD_TIER, CARD_TITLES, type CardType } from '@shared/contract';
import { rollPack } from './roll';

const ALL = Object.keys(CARD_TITLES) as CardType[];
const SEEDS = Array.from({ length: 400 }, (_, i) => i * 7919 + 13);

describe('rollPack', () => {
  it('deals the same five cards for the same seed', () => {
    expect(rollPack(123456, ALL)).toEqual(rollPack(123456, ALL));
  });

  it('fills every slot when generators are available', () => {
    for (const seed of SEEDS.slice(0, 50)) {
      const cards = rollPack(seed, ALL);
      expect(cards).toHaveLength(CARDS_PER_PACK);
      expect(cards.map((c) => c.slot)).toEqual([0, 1, 2, 3, 4]);
    }
  });

  it('never repeats a type while unused ones remain', () => {
    for (const seed of SEEDS) {
      const types = rollPack(seed, ALL).map((c) => c.type);
      expect(new Set(types).size).toBe(types.length);
    }
  });

  it('gives the first two slots a common card', () => {
    for (const seed of SEEDS) {
      const cards = rollPack(seed, ALL);
      expect(cards[0]?.tier).toBe('common');
      expect(cards[1]?.tier).toBe('common');
    }
  });

  it('keeps the tier of the type it dealt', () => {
    for (const seed of SEEDS) {
      for (const card of rollPack(seed, ALL)) expect(card.tier).toBe(CARD_TIER[card.type]);
    }
  });

  it('puts an ultra only in the last slot, and rarely', () => {
    const ultras = SEEDS.map((seed) => rollPack(seed, ALL)).filter((cards) =>
      cards.some((c) => c.tier === 'ultra'),
    );
    for (const cards of ultras) expect(cards.at(-1)?.tier).toBe('ultra');
    expect(ultras.length).toBeGreaterThan(0);
    expect(ultras.length).toBeLessThan(SEEDS.length / 4);
  });

  it('finishes a card at its tier base or one step up', () => {
    const base = { common: 'matte', uncommon: 'foil', rare: 'holo', ultra: 'prism' } as const;
    const next = { matte: 'foil', foil: 'holo', holo: 'prism', prism: 'prism' } as const;
    const shiny = new Set<string>();
    for (const seed of SEEDS) {
      for (const card of rollPack(seed, ALL)) {
        const expected = [base[card.tier], next[base[card.tier]]];
        expect(expected).toContain(card.finish);
        if (card.finish !== base[card.tier]) shiny.add(`${seed}:${card.slot}`);
      }
    }
    // The shiny roll is meant to be rare but real.
    expect(shiny.size).toBeGreaterThan(0);
  });

  it('steps down a tier when nothing of the rolled tier applies', () => {
    const commonsOnly = ALL.filter((t) => CARD_TIER[t] === 'common');
    for (const seed of SEEDS.slice(0, 50)) {
      const cards = rollPack(seed, commonsOnly);
      expect(cards).toHaveLength(CARDS_PER_PACK);
      for (const card of cards) expect(card.tier).toBe('common');
    }
  });

  it('repeats a type only when every applicable one is used', () => {
    const two = ALL.filter((t) => CARD_TIER[t] === 'common').slice(0, 2);
    const cards = rollPack(999, two);
    expect(cards).toHaveLength(CARDS_PER_PACK);
    expect(new Set(cards.map((c) => c.type)).size).toBe(2);
  });

  it('deals nothing when no generator applies', () => {
    expect(rollPack(1, [])).toEqual([]);
  });
});
