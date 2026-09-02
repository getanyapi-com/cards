import { describe, expect, it } from 'vitest';
import { subredditsGenerator } from './subreddits';
import { fakeAnyApi, fakeLlm, noopLog } from './testing';
import { EMPTY_REDDIT, LINEAR_PROFILE, REDDIT_SEARCH, SUBREDDIT_DETAILS_A, SUBREDDIT_DETAILS_B } from './fixtures';

const PICKS = JSON.stringify({
  headline: 'Two rooms worth showing up in',
  picks: [
    { index: 0, subtitle: 'Reply here' },
    { index: 1, subtitle: 'And here' },
  ],
});

function run(replies: Parameters<typeof fakeAnyApi>[0]) {
  const anyapi = fakeAnyApi(replies);
  const llm = fakeLlm([PICKS]);
  return { anyapi, llm, card: subredditsGenerator.generate({ profile: LINEAR_PROFILE, anyapi, llm, log: noopLog }) };
}

describe('subreddits', () => {
  it('stops at the first rung and spends what is left on member counts', async () => {
    const { anyapi, llm, card } = run({
      'reddit.search': [{ output: REDDIT_SEARCH, costUsd: 0.0009 }],
      'reddit.subreddit_details': [
        { output: SUBREDDIT_DETAILS_A, costUsd: 0.0012 },
        { output: SUBREDDIT_DETAILS_B, costUsd: 0.0012 },
      ],
    });
    const result = await card;

    expect(anyapi.calls.map((c) => c.sku)).toEqual([
      'reddit.search',
      'reddit.subreddit_details',
      'reddit.subreddit_details',
    ]);
    expect(anyapi.calls[0]?.input.query).toBe('"linear.app"');
    expect(llm.prompts[0]?.user).toContain('Reddit threads that link or name linear.app');
    // Every item points at a thread the API returned, and the stat is the real one.
    expect(result.items.every((i) => i.url?.startsWith('https://www.reddit.com/r/'))).toBe(true);
    expect(result.items[0]?.meta).toMatch(/active this week/);
    expect(result.sources.reduce((s, x) => s + x.costUsd, 0)).toBeCloseTo(0.0033);
  });

  it('climbs to the problem search when nothing names the brand, and says so', async () => {
    const anyapi = fakeAnyApi({
      'reddit.search': [{ output: EMPTY_REDDIT }, { output: EMPTY_REDDIT }, { output: REDDIT_SEARCH, costUsd: 0.0009 }],
      'reddit.subreddit_details': [{ output: SUBREDDIT_DETAILS_A }],
    });
    const llm = fakeLlm([PICKS]);
    const result = await subredditsGenerator.generate({ profile: LINEAR_PROFILE, anyapi, llm, log: noopLog });

    expect(result.headline.length).toBeGreaterThan(0);
    expect(llm.prompts.at(-1)?.user).toContain('Nobody on Reddit has mentioned Linear yet');
    // Three searches used the whole budget, so no member count was bought.
    expect(anyapi.calls.filter((c) => c.sku === 'reddit.subreddit_details')).toHaveLength(0);
    // All three searches billed, empty ones included, and all three are on the receipt.
    expect(result.sources.map((s) => s.sku)).toEqual(['reddit.search', 'reddit.search', 'reddit.search']);
  });

  it('never spends more than the common tier allows', async () => {
    const { anyapi, card } = run({
      'reddit.search': [{ output: REDDIT_SEARCH }],
      'reddit.subreddit_details': [{ output: SUBREDDIT_DETAILS_A }],
    });
    await card;
    expect(anyapi.calls.length).toBeLessThanOrEqual(3);
  });

  it('throws when every rung of the ladder came back empty', async () => {
    const anyapi = fakeAnyApi({ 'reddit.search': [{ output: EMPTY_REDDIT }] });
    await expect(
      subredditsGenerator.generate({ profile: LINEAR_PROFILE, anyapi, llm: fakeLlm([PICKS]), log: noopLog }),
    ).rejects.toThrow('Reddit had nothing');
  });

  it('keeps going when a rung errors instead of failing the card', async () => {
    const anyapi = fakeAnyApi({
      'reddit.search': [new Error('502 upstream'), { output: REDDIT_SEARCH }],
      'reddit.subreddit_details': [{ output: SUBREDDIT_DETAILS_A }],
    });
    const result = await subredditsGenerator.generate({
      profile: LINEAR_PROFILE,
      anyapi,
      llm: fakeLlm([PICKS]),
      log: noopLog,
    });
    expect(result.items.length).toBeGreaterThanOrEqual(2);
    // The failed call is not on the receipt, because a failed call is not billed.
    expect(result.sources.map((s) => s.sku)).not.toContain(undefined);
    expect(result.sources).toHaveLength(2);
  });
});
