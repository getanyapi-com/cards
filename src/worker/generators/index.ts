import type { CardType } from '@shared/contract';
import { CARD_TIER } from '@shared/contract';
import type { CardGenerator } from './types';
import { subredditsGenerator } from './subreddits';
import { xOpeningsGenerator } from './x-openings';
import { searchQuestionsGenerator } from './search-questions';
import { competitorAdsGenerator } from './competitor-ads';
import { hnMentionsGenerator } from './hn-mentions';
import { ugcCreatorsGenerator } from './ugc-creators';
import { competitorEngagersGenerator } from './competitor-engagers';
import { hiringSignalsGenerator } from './hiring-signals';
import { reviewGapGenerator } from './review-gap';
import { seoAuditGenerator } from './seo-audit';
import { playbookGenerator } from './playbook';

// One generator per CardType. The pipeline rolls a pack from this record, so a
// card type that is not here cannot be dealt.
export const GENERATORS: Record<CardType, CardGenerator> = {
  subreddits: subredditsGenerator,
  x_openings: xOpeningsGenerator,
  search_questions: searchQuestionsGenerator,
  competitor_ads: competitorAdsGenerator,
  hn_mentions: hnMentionsGenerator,
  ugc_creators: ugcCreatorsGenerator,
  competitor_engagers: competitorEngagersGenerator,
  hiring_signals: hiringSignalsGenerator,
  review_gap: reviewGapGenerator,
  seo_audit: seoAuditGenerator,
  playbook: playbookGenerator,
};

// The tier a card is dealt at belongs to the contract, not to the generator, so
// this proves the two never drift apart.
for (const [type, generator] of Object.entries(GENERATORS) as Array<[CardType, CardGenerator]>) {
  if (generator.type !== type || generator.tier !== CARD_TIER[type]) {
    throw new Error(`generator ${type} disagrees with the contract`);
  }
}
