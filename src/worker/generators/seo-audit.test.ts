import { describe, expect, it } from 'vitest';
import { seoAuditGenerator } from './seo-audit';
import { fakeAnyApi, fakeLlm, noopLog } from './testing';
import {
  AHREFS_BACKLINKS,
  AHREFS_KEYWORD_A,
  AHREFS_KEYWORD_B,
  AHREFS_OVERVIEW_MINE,
  AHREFS_OVERVIEW_RIVAL,
  LINEAR_PROFILE,
} from './fixtures';

const NOTHING = { found: false, data: { items: [] } };

const PICKS = JSON.stringify({
  headline: 'One keyword is open at difficulty 16',
  picks: [
    { index: 0, subtitle: 'Where you stand' },
    { index: 1, subtitle: 'Write this page' },
    { index: 2, subtitle: 'Then this one' },
  ],
});

describe('seo_audit', () => {
  it('buys the domain, two keywords, the backlinks and the rival, and nothing else', async () => {
    const anyapi = fakeAnyApi({
      'ahrefs.overview': [
        { output: AHREFS_OVERVIEW_MINE, costUsd: 0.02145 },
        { output: AHREFS_OVERVIEW_RIVAL, costUsd: 0.02145 },
      ],
      'ahrefs.keywords': [
        { output: AHREFS_KEYWORD_A, costUsd: 0.02145 },
        { output: AHREFS_KEYWORD_B, costUsd: 0.02145 },
      ],
      'ahrefs.backlinks': [{ output: AHREFS_BACKLINKS, costUsd: 0.0215 }],
    });
    const llm = fakeLlm([PICKS]);
    const result = await seoAuditGenerator.generate({ profile: LINEAR_PROFILE, anyapi, llm, log: noopLog });

    expect(anyapi.calls.map((c) => c.sku)).toEqual([
      'ahrefs.overview',
      'ahrefs.keywords',
      'ahrefs.keywords',
      'ahrefs.backlinks',
      'ahrefs.overview',
    ]);
    expect(anyapi.calls[4]?.input.url).toBe('atlassian.com');
    // The easier keyword leads, and the backlink item carries the real link.
    expect(llm.prompts[0]?.user).toContain('difficulty 16');
    expect(llm.prompts[0]?.user).toContain('https://www.figma.com/resource-library/web-design-and-development/');
    expect(llm.prompts[0]?.user).toContain('the rival is 8 rating points ahead');
    expect(result.sources).toHaveLength(5);
  });

  it('tries the www spelling when the bare domain has no rating', async () => {
    const anyapi = fakeAnyApi({
      'ahrefs.overview': [{ output: NOTHING }, { output: AHREFS_OVERVIEW_MINE }, { output: AHREFS_OVERVIEW_RIVAL }],
      'ahrefs.keywords': [{ output: AHREFS_KEYWORD_A }],
      'ahrefs.backlinks': [{ output: AHREFS_BACKLINKS }],
    });
    await seoAuditGenerator.generate({ profile: LINEAR_PROFILE, anyapi, llm: fakeLlm([PICKS]), log: noopLog });

    expect(anyapi.calls.slice(0, 2).map((c) => c.input.url)).toEqual(['linear.app', 'www.linear.app']);
  });

  it('still builds the card from backlinks alone when Ahrefs has no rating', async () => {
    const anyapi = fakeAnyApi({
      'ahrefs.overview': [{ output: NOTHING }],
      'ahrefs.keywords': [{ output: AHREFS_KEYWORD_A }, { output: AHREFS_KEYWORD_B }],
      'ahrefs.backlinks': [{ output: AHREFS_BACKLINKS }],
    });
    const llm = fakeLlm([PICKS]);
    const result = await seoAuditGenerator.generate({ profile: LINEAR_PROFILE, anyapi, llm, log: noopLog });

    expect(llm.prompts[0]?.user).toContain('Ahrefs has no rating for this domain');
    expect(result.items.length).toBeGreaterThanOrEqual(2);
  });

  it('throws when Ahrefs has nothing at all', async () => {
    const anyapi = fakeAnyApi({
      'ahrefs.overview': [{ output: NOTHING }],
      'ahrefs.keywords': [{ output: NOTHING }],
      'ahrefs.backlinks': [{ output: NOTHING }],
    });
    await expect(
      seoAuditGenerator.generate({ profile: LINEAR_PROFILE, anyapi, llm: fakeLlm([PICKS]), log: noopLog }),
    ).rejects.toThrow('Ahrefs has no rating, keyword or backlink data');
  });
});
