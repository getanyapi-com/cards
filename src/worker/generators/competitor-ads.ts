import type { CompanyProfile } from '@shared/contract';
import type { CardGenerator, GeneratorContext } from './types';
import type { AdvertiserSearchOutput, FacebookAdsOutput, GoogleAdsOutput } from './shapes';
import { CallBudget } from './budget';
import { facebookAdUrl } from './links';
import { clamp, compactNumber } from './text';
import { writeCard, type Candidate } from './prompts';

interface Rung {
  subject: string;
  self: boolean;
  run: (budget: CallBudget) => Promise<Candidate[]>;
}

// Meta first: its Ad Library is the only one of the two that returns the ad copy,
// and copy is the thing worth reading. Google's library returns a link to the ad
// instead, which is the next best evidence.
function facebookRung(subject: string, self: boolean): Rung {
  return {
    subject,
    self,
    run: async (budget) => {
      const out = await budget.run<FacebookAdsOutput>('facebook.company_ads', {
        companyName: subject,
        status: 'ACTIVE',
        sortBy: 'impressions',
      });
      return (out?.data?.ads ?? [])
        .filter((ad) => ad.text?.trim())
        .slice(0, 6)
        .map((ad) => ({
          title: clamp(ad.text.replace(/\s+/g, ' '), 170),
          url: facebookAdUrl(ad.id),
          meta: `${ad.pageName}, ${ad.adCount > 1 ? `${compactNumber(ad.adCount)} versions` : 'Meta ad'}`,
          context: `running on ${ad.active ? 'active' : 'ended'} status since ${new Date(ad.startDate * 1000).toISOString().slice(0, 10)}`,
        }));
    },
  };
}

function googleRung(subject: string, domain: string, self: boolean): Rung {
  return {
    subject,
    self,
    run: async (budget) => {
      const out = await budget.run<GoogleAdsOutput>('google_ads.company_ads', { domain, region: 'US' });
      return (out?.data?.ads ?? []).slice(0, 6).map((ad) => ({
        title: `${ad.advertiserName} ${ad.format || 'text'} ad`,
        url: ad.adUrl,
        meta: `seen ${String(ad.lastShown).slice(0, 10)}`,
        context: `first shown ${ad.firstShown}, Google Ads Transparency Center`,
      }));
    },
  };
}

function advertiserRung(category: string): Rung {
  return {
    subject: category,
    self: false,
    run: async (budget) => {
      const out = await budget.run<AdvertiserSearchOutput>('google_ads.advertiser_search', { query: category });
      return (out?.data?.advertisers ?? [])
        .filter((a) => a.adsEstimate > 0)
        .slice(0, 6)
        .map((a) => ({
          title: a.name,
          meta: `${compactNumber(a.adsEstimate)} ads live in ${a.region}`,
          context: 'found by searching the Google Ads Transparency Center for the category',
        }));
    },
  };
}

// Only the top rival gets a turn. A second one would eat the whole three call
// budget and the card would never reach its own last rung, which is the one that
// guarantees a card exists at all.
function ladder(profile: CompanyProfile): Rung[] {
  const rungs: Rung[] = [];
  const competitor = profile.competitors[0];
  if (competitor) {
    rungs.push(facebookRung(competitor.name, false));
    if (competitor.domain) rungs.push(googleRung(competitor.name, competitor.domain, false));
  }
  rungs.push(googleRung(profile.name, profile.domain, true));
  rungs.push(facebookRung(profile.name, true));
  rungs.push(advertiserRung(profile.category));
  return rungs;
}

export const competitorAdsGenerator: CardGenerator = {
  type: 'competitor_ads',
  tier: 'common',
  applies: () => true,
  async generate(ctx: GeneratorContext) {
    const budget = new CallBudget(ctx.anyapi, 3, ctx.log);
    const skipped: string[] = [];
    for (const rung of ladder(ctx.profile)) {
      if (budget.remaining === 0) break;
      const candidates = await rung.run(budget);
      if (candidates.length < 2) {
        skipped.push(rung.subject);
        continue;
      }
      const finding = rung.self
        ? `No competitor of ${ctx.profile.name} is running ads we can find${skipped.length ? ` (we checked ${skipped.join(', ')})` : ''}. These are ${ctx.profile.name}'s own live ads. Say in the headline that the category is wide open on paid.`
        : candidates[0]?.url
          ? `${rung.subject} is running these ads right now.`
          : `Nobody you named runs ads, but these advertisers are buying the category "${rung.subject}". Say that in the headline.`;
      const written = await writeCard(ctx, {
        what: 'the ads a rival is paying to run right now, and what their copy claims',
        finding,
        candidates,
        minItems: 2,
        maxItems: 4,
      });
      return { ...written, sources: budget.sources };
    }
    throw new Error('No ad library had live ads for this company, its rivals, or its category.');
  },
};
