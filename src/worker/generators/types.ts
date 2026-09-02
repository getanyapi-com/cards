import type { Card, CardItem, CardSource, CardType, CompanyProfile, Tier } from '@shared/contract';
import type { AnyApiClient } from '../lib/anyapi';
import type { LlmClient } from '../lib/llm';

export interface GeneratorContext {
  profile: CompanyProfile;
  anyapi: AnyApiClient;
  llm: LlmClient;
  log: (msg: string, data?: Record<string, unknown>) => void;
}

export interface GeneratedCard {
  headline: string;
  items: CardItem[];
  note?: string;
  sources: CardSource[]; // one entry per paid AnyAPI call; model cost goes in modelCostUsd
  modelCostUsd: number;
}

export interface CardGenerator {
  type: CardType;
  tier: Tier;
  // Whether this card can be built for the profile at all. The roll only picks
  // among generators that apply, so a card never shows up empty.
  applies(profile: CompanyProfile): boolean;
  generate(ctx: GeneratorContext): Promise<GeneratedCard>;
}

export type FinishedCard = Pick<Card, 'headline' | 'items' | 'note' | 'sources' | 'costUsd'>;
