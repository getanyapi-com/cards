import type { CardSource } from '@shared/contract';
import type { AnyApiClient } from '../lib/anyapi';

// A card's whole relationship with AnyAPI. It counts calls so a tier's cap is a
// property of the object rather than a rule each generator has to remember, and
// it records the gateway's own costUsd so the receipt on the card is never a guess.
export class CallBudget {
  private used = 0;
  readonly sources: CardSource[] = [];

  constructor(
    private readonly anyapi: AnyApiClient,
    readonly max: number,
    private readonly log: (msg: string, data?: Record<string, unknown>) => void,
  ) {}

  get remaining(): number {
    return Math.max(0, this.max - this.used);
  }

  get spentUsd(): number {
    return this.sources.reduce((sum, s) => sum + s.costUsd, 0);
  }

  // Returns undefined instead of throwing: a rung that fails is a rung the
  // ladder should step past, not the end of the card.
  async run<T>(sku: string, input: Record<string, unknown>): Promise<T | undefined> {
    if (this.remaining === 0) {
      this.log('budget exhausted', { sku, max: this.max });
      return undefined;
    }
    this.used += 1;
    try {
      const result = await this.anyapi.run<T>(sku, input, { timeoutMs: 45_000 });
      this.sources.push({ sku, costUsd: result.costUsd });
      this.log('anyapi ok', { sku, costUsd: result.costUsd, items: result.items });
      return result.output;
    } catch (error) {
      this.log('anyapi failed', { sku, error: String(error) });
      return undefined;
    }
  }
}
