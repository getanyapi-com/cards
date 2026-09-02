import { describe, expect, it } from 'vitest';
import { xOpeningsGenerator } from './x-openings';
import { fakeAnyApi, fakeLlm, noopLog } from './testing';
import { EMPTY_TWITTER, LINEAR_PROFILE, TWITTER_SEARCH } from './fixtures';
import type { TwitterSearchOutput } from './shapes';

const PICKS = JSON.stringify({
  headline: 'Three posts worth a reply',
  picks: [
    { index: 0, subtitle: 'Reply here' },
    { index: 1, subtitle: 'And here' },
    { index: 2, subtitle: 'And this one' },
  ],
});

describe('x_openings', () => {
  it('asks the brand rung first, with the category words that stop a common name matching everything', async () => {
    const anyapi = fakeAnyApi({ 'twitter.search': [{ output: TWITTER_SEARCH, costUsd: 0.00065 }] });
    const llm = fakeLlm([PICKS]);
    const result = await xOpeningsGenerator.generate({ profile: LINEAR_PROFILE, anyapi, llm, log: noopLog });

    expect(anyapi.calls).toHaveLength(1);
    expect(anyapi.calls[0]?.input.query).toBe(
      '"Linear" issue tracking lang:en -filter:retweets -filter:replies',
    );
    expect(result.items.every((i) => i.url?.startsWith('https://x.com/'))).toBe(true);
    expect(result.items[0]?.meta).toMatch(/^@\S+, /);
  });

  it('drops the company talking to its own customers', async () => {
    const support: TwitterSearchOutput = {
      found: true,
      data: {
        items: [
          {
            id: '1',
            url: 'https://x.com/i/web/status/1',
            text: 'Can you tell me more about what is failing? You can drop a note to support@linear.app any time.',
            authorUsername: 'someone',
            createdUtc: 1788239553,
          },
          {
            id: '2',
            url: 'https://x.com/i/web/status/2',
            text: 'We just shipped a new triage view and it is already saving our team hours every week.',
            authorUsername: 'linear',
            createdUtc: 1788239553,
          },
        ],
        nextCursor: null,
      },
    };
    const anyapi = fakeAnyApi({ 'twitter.search': [{ output: support }, { output: TWITTER_SEARCH }] });
    const llm = fakeLlm([PICKS]);
    await xOpeningsGenerator.generate({ profile: LINEAR_PROFILE, anyapi, llm, log: noopLog });

    // Both posts were filtered out, so the ladder moved on to the problem rung.
    expect(anyapi.calls).toHaveLength(2);
    expect(anyapi.calls[1]?.input.query).toContain('OR');
  });

  it('says plainly when the posts are about the problem rather than the brand', async () => {
    const anyapi = fakeAnyApi({ 'twitter.search': [{ output: EMPTY_TWITTER }, { output: TWITTER_SEARCH }] });
    const llm = fakeLlm([PICKS]);
    await xOpeningsGenerator.generate({ profile: LINEAR_PROFILE, anyapi, llm, log: noopLog });

    expect(llm.prompts[0]?.user).toContain('No recent post on X names Linear');
  });

  it('throws when all three rungs come back empty', async () => {
    const anyapi = fakeAnyApi({ 'twitter.search': [{ output: EMPTY_TWITTER }] });
    await expect(
      xOpeningsGenerator.generate({ profile: LINEAR_PROFILE, anyapi, llm: fakeLlm([PICKS]), log: noopLog }),
    ).rejects.toThrow('X had no recent posts');
    expect(anyapi.calls).toHaveLength(3);
  });
});
