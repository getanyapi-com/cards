import { describe, expect, it } from 'vitest';
import { competitorAdsGenerator } from './competitor-ads';
import { fakeAnyApi, fakeLlm, noopLog } from './testing';
import { LINEAR_PROFILE } from './fixtures';
import type { AdvertiserSearchOutput, FacebookAdsOutput, GoogleAdsOutput } from './shapes';

const NO_FB: FacebookAdsOutput = { found: false, data: { ads: [] } };
const NO_GOOGLE: GoogleAdsOutput = { found: false, data: { ads: [], adsEstimate: 0 } };

const FB_ADS: FacebookAdsOutput = {
  found: true,
  data: {
    ads: [
      { id: '1001', text: 'Ship faster with the tracker your engineers will not fight.', pageName: 'Jira', active: true, adCount: 4, startDate: 1780000000 },
      { id: '1002', text: 'Move your team off spreadsheets in an afternoon.', pageName: 'Jira', active: true, adCount: 2, startDate: 1781000000 },
    ],
  },
};

const OWN_ADS: GoogleAdsOutput = {
  found: true,
  data: {
    adsEstimate: 12,
    ads: [
      { adUrl: 'https://adstransparency.google.com/advertiser/AR1/creative/C1', advertiserName: 'Linear', format: 'text', firstShown: '2026-01-02', lastShown: '2026-08-30' },
      { adUrl: 'https://adstransparency.google.com/advertiser/AR1/creative/C2', advertiserName: 'Linear', format: 'video', firstShown: '2026-03-02', lastShown: '2026-08-31' },
    ],
  },
};

const ADVERTISERS: AdvertiserSearchOutput = {
  found: true,
  data: {
    advertisers: [
      { advertiserId: 'AR9', name: 'Monday.com', region: 'US', adsEstimate: 400 },
      { advertiserId: 'AR8', name: 'Wrike', region: 'US', adsEstimate: 120 },
    ],
  },
};

const PICKS = JSON.stringify({
  headline: 'Your rival is buying this category',
  picks: [
    { index: 0, subtitle: 'The claim they lead with' },
    { index: 1, subtitle: 'The second angle' },
  ],
});

describe('competitor_ads', () => {
  it('reads Meta first, because it is the library that returns the ad copy', async () => {
    const anyapi = fakeAnyApi({ 'facebook.company_ads': [{ output: FB_ADS, costUsd: 0.002 }] });
    const llm = fakeLlm([PICKS]);
    const result = await competitorAdsGenerator.generate({ profile: LINEAR_PROFILE, anyapi, llm, log: noopLog });

    expect(anyapi.calls[0]?.sku).toBe('facebook.company_ads');
    expect(anyapi.calls[0]?.input.companyName).toBe('Jira');
    expect(result.items[0]?.url).toBe('https://www.facebook.com/ads/library/?id=1001');
    expect(llm.prompts[0]?.user).toContain('Jira is running these ads right now');
  });

  it('falls through to the company itself and names that as the finding', async () => {
    const anyapi = fakeAnyApi({
      'facebook.company_ads': [{ output: NO_FB }],
      'google_ads.company_ads': [{ output: NO_GOOGLE }, { output: OWN_ADS }],
    });
    const llm = fakeLlm([PICKS]);
    const result = await competitorAdsGenerator.generate({ profile: LINEAR_PROFILE, anyapi, llm, log: noopLog });

    expect(anyapi.calls.map((c) => c.input.domain ?? c.input.companyName)).toEqual([
      'Jira',
      'atlassian.com',
      'linear.app',
    ]);
    expect(llm.prompts[0]?.user).toContain('No competitor of Linear is running ads');
    expect(result.items[0]?.url).toContain('adstransparency.google.com');
  });

  it('shows who is bidding on the category when no named brand runs ads', async () => {
    const noRivals = { ...LINEAR_PROFILE, competitors: [] };
    const anyapi = fakeAnyApi({
      'google_ads.company_ads': [{ output: NO_GOOGLE }],
      'facebook.company_ads': [{ output: NO_FB }],
      'google_ads.advertiser_search': [{ output: ADVERTISERS }],
    });
    const llm = fakeLlm([PICKS]);
    const result = await competitorAdsGenerator.generate({ profile: noRivals, anyapi, llm, log: noopLog });

    expect(anyapi.calls.map((c) => c.sku)).toEqual([
      'google_ads.company_ads',
      'facebook.company_ads',
      'google_ads.advertiser_search',
    ]);
    expect(llm.prompts[0]?.user).toContain('Nobody you named runs ads');
    expect(result.items[0]?.meta).toBe('400 ads live in US');
  });

  it('throws when no library has a live ad anywhere on the ladder', async () => {
    const anyapi = fakeAnyApi({
      'facebook.company_ads': [{ output: NO_FB }],
      'google_ads.company_ads': [{ output: NO_GOOGLE }],
    });
    await expect(
      competitorAdsGenerator.generate({ profile: LINEAR_PROFILE, anyapi, llm: fakeLlm([PICKS]), log: noopLog }),
    ).rejects.toThrow('No ad library had live ads');
    // The common tier ceiling holds even when every rung is a miss.
    expect(anyapi.calls).toHaveLength(3);
  });
});
