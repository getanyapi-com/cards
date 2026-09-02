import { describe, expect, it } from 'vitest';
import { cardCostUsd, isOpen, parseCapUsd, roundUsd } from './spend';

describe('parseCapUsd', () => {
  it('reads the env string', () => {
    expect(parseCapUsd('50')).toBe(50);
    expect(parseCapUsd('2.5')).toBe(2.5);
  });

  it('closes the shop on anything it cannot read', () => {
    // Failing towards "no pack" is the safe direction when the number is money.
    expect(parseCapUsd(undefined)).toBe(0);
    expect(parseCapUsd('')).toBe(0);
    expect(parseCapUsd('lots')).toBe(0);
    expect(parseCapUsd('-1')).toBe(0);
  });
});

describe('isOpen', () => {
  it('closes once spend reaches the cap', () => {
    expect(isOpen(0, 50)).toBe(true);
    expect(isOpen(49.999, 50)).toBe(true);
    expect(isOpen(50, 50)).toBe(false);
    expect(isOpen(51, 50)).toBe(false);
    expect(isOpen(0, 0)).toBe(false);
  });
});

describe('cardCostUsd', () => {
  it('adds every paid call to the model cost', () => {
    expect(
      cardCostUsd(0.002, [
        { sku: 'reddit.search', costUsd: 0.004 },
        { sku: 'x.search', costUsd: 0.01 },
      ]),
    ).toBe(0.016);
  });

  it('ignores a missing or broken number rather than poisoning the ledger', () => {
    expect(cardCostUsd(Number.NaN, [{ sku: 'a', costUsd: 0.5 }])).toBe(0.5);
    expect(cardCostUsd(0.5, [{ sku: 'a', costUsd: Number.NaN }])).toBe(0.5);
    expect(cardCostUsd(0, [])).toBe(0);
  });

  it('rounds so repeated adding does not drift', () => {
    expect(roundUsd(0.1 + 0.2)).toBe(0.3);
    expect(cardCostUsd(0.1, [{ sku: 'a', costUsd: 0.2 }])).toBe(0.3);
  });
});
