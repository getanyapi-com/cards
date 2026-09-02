import { describe, expect, it } from 'vitest';
import { CARD_TIER, CARD_TITLES, type CardType } from '@shared/contract';
import { GENERATORS } from './index';
import { LINEAR_PROFILE } from './fixtures';

describe('GENERATORS', () => {
  it('has one generator per card type, at the tier the contract prints on the card', () => {
    const types = Object.keys(CARD_TITLES) as CardType[];
    expect(Object.keys(GENERATORS).sort()).toEqual([...types].sort());
    for (const type of types) {
      expect(GENERATORS[type].type).toBe(type);
      expect(GENERATORS[type].tier).toBe(CARD_TIER[type]);
    }
  });

  it('deals every card to a business with a named rival', () => {
    const applies = Object.values(GENERATORS).filter((g) => g.applies(LINEAR_PROFILE));
    expect(applies).toHaveLength(Object.keys(GENERATORS).length);
  });

  it('holds back only the two rival cards when nobody named a rival', () => {
    const alone = { ...LINEAR_PROFILE, competitors: [] };
    const withheld = Object.values(GENERATORS)
      .filter((g) => !g.applies(alone))
      .map((g) => g.type)
      .sort();
    expect(withheld).toEqual(['competitor_engagers', 'review_gap']);
  });
});
