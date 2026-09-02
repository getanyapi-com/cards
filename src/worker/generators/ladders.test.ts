import { describe, expect, it } from 'vitest';
import type { CardType } from '@shared/contract';
import { GENERATORS } from './index';
import { fakeAnyApi, fakeLlm, noopLog, type SkuReply } from './testing';
import {
  AHREFS_BACKLINKS,
  AHREFS_KEYWORD_A,
  AHREFS_OVERVIEW_MINE,
  LINEAR_PROFILE,
  REDDIT_SEARCH,
  SUBREDDIT_DETAILS_A,
  TWITTER_SEARCH,
} from './fixtures';

// Every generator has to behave the same way at both ends of its ladder: give it
// what the last rung would return and it builds a card; give it nothing anywhere
// and it throws rather than shipping an empty card. The four cards with captured
// fixtures have their own files; this covers the rest.

const PICKS = JSON.stringify({
  headline: 'A headline',
  picks: [0, 1, 2, 3, 4].map((index) => ({ index, title: `Day ${index + 1}`, subtitle: 'Do this' })),
});

// One mixed result page, because the generators that lean on Google are each
// hunting a different host in it.
const SEARCH_LINKS = [
  'https://www.linkedin.com/company/atlassian/',
  'https://www.g2.com/products/jira/reviews',
  'https://www.capterra.com/p/135003/Jira/',
  'https://example.com/blog/post',
];

const search = (): SkuReply => ({
  output: {
    found: true,
    data: {
      query: 'q',
      results: SEARCH_LINKS.map((link, i) => ({
        title: `Result ${i}`,
        link,
        snippet: 'A snippet worth reading',
        position: i + 1,
      })),
    },
  },
});

const people = (n: number) => ({
  found: true,
  data: {
    items: Array.from({ length: n }, (_, i) => ({
      actor: { name: `Person ${i}`, position: 'Head of Engineering', linkedinUrl: `https://www.linkedin.com/in/p${i}/` },
      reactionType: 'LIKE',
    })),
  },
});

const jobs = (n: number) => ({
  found: true,
  data: {
    items: Array.from({ length: n }, (_, i) => ({
      title: `Staff Engineer ${i}`,
      url: `https://www.linkedin.com/jobs/view/${i}`,
      location: 'Remote',
      company: { name: 'Jira' },
      createdUtc: 1788000000,
    })),
  },
});

// The reply each SKU gives on the happy path, and the empty version of the same
// shape. A generator only ever sees SKUs it asks for.
const FULL: Record<string, SkuReply> = {
  'reddit.search': { output: REDDIT_SEARCH },
  'reddit.subreddit_details': { output: SUBREDDIT_DETAILS_A },
  'twitter.search': { output: TWITTER_SEARCH },
  'google.search': search(),
  'google.autocomplete': {
    output: { found: true, data: { query: 'q', suggestions: ['one', 'two', 'three', 'four', 'five'].map((value) => ({ value })) } },
  },
  'hackernews.search': {
    output: {
      found: true,
      data: {
        results: Array.from({ length: 4 }, (_, i) => ({
          id: `4200${i}`,
          title: `Story ${i}`,
          url: 'https://example.com/story',
          author: 'pg',
          points: 90 + i,
          comments: 30 + i,
          createdUtc: 1788000000,
        })),
      },
    },
  },
  'tiktok.search_users': {
    output: {
      found: true,
      data: {
        users: Array.from({ length: 4 }, (_, i) => ({ handle: `creator${i}`, nickname: `Creator ${i}`, followers: 90_000 - i })),
      },
    },
  },
  'tiktok.profile_contact': {
    output: { found: true, data: { handle: 'creator0', profileUrl: 'https://www.tiktok.com/@creator0', primaryEmail: 'hi@creator0.com' } },
  },
  'instagram.search_profiles': { output: { found: false, data: { profiles: [] } } },
  'linkedin.company_posts': {
    output: {
      found: true,
      data: {
        items: [
          {
            id: 'p1',
            url: 'https://www.linkedin.com/feed/update/urn:li:activity:1/',
            text: 'We shipped a new triage view this week and here is what changed.',
            createdUtc: 1788000000,
            engagement: { likes: 240, comments: 30 },
          },
        ],
      },
    },
  },
  'linkedin.post_reactions': { output: people(6) },
  'linkedin.jobs': { output: jobs(5) },
  'ahrefs.overview': { output: AHREFS_OVERVIEW_MINE },
  'ahrefs.keywords': { output: AHREFS_KEYWORD_A },
  'ahrefs.backlinks': { output: AHREFS_BACKLINKS },
  'g2.reviews': {
    output: {
      found: true,
      data: {
        items: Array.from({ length: 4 }, (_, i) => ({
          id: `r${i}`,
          dislikes: `The search is slow and the ${i} filters never stick between sessions.`,
          rating: 2,
          url: `https://www.g2.com/reviews/r${i}`,
          marketSegment: 'Mid-Market',
        })),
      },
    },
  },
  'facebook.company_ads': {
    output: {
      found: true,
      data: {
        ads: Array.from({ length: 3 }, (_, i) => ({
          id: `a${i}`,
          text: `Ship faster with the tracker your engineers will not fight, version ${i}.`,
          pageName: 'Jira',
          active: true,
          adCount: 2,
          startDate: 1780000000,
        })),
      },
    },
  },
};

const EMPTY: Record<string, SkuReply> = {
  'reddit.search': { output: { found: false, data: { posts: [], nextCursor: null } } },
  'reddit.subreddit_details': { output: { found: false, data: null } },
  'twitter.search': { output: { found: false, data: { items: [], nextCursor: null } } },
  'google.search': { output: { found: false, data: { query: 'q', results: [] } } },
  'google.autocomplete': { output: { found: false, data: { query: 'q', suggestions: [] } } },
  'hackernews.search': { output: { found: false, data: { results: [] } } },
  'tiktok.search_users': { output: { found: false, data: { users: [] } } },
  'instagram.search_profiles': { output: { found: false, data: { profiles: [] } } },
  'youtube.search': { output: { found: false, data: { videos: [] } } },
  'linkedin.company_posts': { output: { found: false, data: { items: [] } } },
  'linkedin.post_reactions': { output: { found: false, data: { items: [] } } },
  'linkedin.post_comments': { output: { found: false, data: { items: [] } } },
  'linkedin.jobs': { output: { found: false, data: { items: [] } } },
  'indeed.jobs': { output: { found: false, data: { items: [] } } },
  'ahrefs.overview': { output: { found: false, data: { items: [] } } },
  'ahrefs.keywords': { output: { found: false, data: { items: [] } } },
  'ahrefs.backlinks': { output: { found: false, data: { items: [] } } },
  'g2.reviews': { output: { found: false, data: { items: [] } } },
  'capterra.reviews': { output: { found: false, data: { items: [] } } },
  'trustpilot.reviews': { output: { found: false, data: { items: [] } } },
  'facebook.company_ads': { output: { found: false, data: { ads: [] } } },
  'google_ads.company_ads': { output: { found: false, data: { ads: [], adsEstimate: 0 } } },
  'google_ads.advertiser_search': { output: { found: false, data: { advertisers: [] } } },
  'tiktok.profile_contact': { output: { found: false, data: { handle: 'x', emails: [] } } },
  'instagram.profile_contact': { output: { found: false, data: { handle: 'x', emails: [] } } },
};

function queues(source: Record<string, SkuReply>): Record<string, SkuReply[]> {
  return Object.fromEntries(Object.entries(source).map(([sku, reply]) => [sku, [reply]]));
}

const types = Object.keys(GENERATORS) as CardType[];

describe.each(types)('%s', (type) => {
  const generator = GENERATORS[type];

  it('builds a card from what its ladder found', async () => {
    const anyapi = fakeAnyApi(queues({ ...EMPTY, ...FULL }));
    const card = await generator.generate({ profile: LINEAR_PROFILE, anyapi, llm: fakeLlm([PICKS]), log: noopLog });

    expect(card.headline.length).toBeGreaterThan(0);
    expect(card.items.length).toBeGreaterThanOrEqual(2);
    expect(card.items.length).toBeLessThanOrEqual(6);
    // Nothing on a card is longer than the contract says it can be.
    expect(card.headline.length).toBeLessThanOrEqual(140);
    // Every URL came out of a payload, so every URL is absolute and real.
    for (const item of card.items) {
      if (item.url) expect(item.url).toMatch(/^https:\/\//);
    }
    expect(card.sources.length).toBeGreaterThan(0);
  });

  it('throws rather than shipping an empty card when every rung is empty', async () => {
    const anyapi = fakeAnyApi(queues(EMPTY));
    await expect(
      generator.generate({ profile: LINEAR_PROFILE, anyapi, llm: fakeLlm([PICKS]), log: noopLog }),
    ).rejects.toThrow();
  });

  it('never spends more calls than its tier allows', async () => {
    const caps: Record<string, number> = { common: 3, uncommon: 5, rare: 8, ultra: 10 };
    const anyapi = fakeAnyApi(queues(EMPTY));
    await generator.generate({ profile: LINEAR_PROFILE, anyapi, llm: fakeLlm([PICKS]), log: noopLog }).catch(() => {});
    expect(anyapi.calls.length).toBeLessThanOrEqual(caps[generator.tier]!);
  });
});
