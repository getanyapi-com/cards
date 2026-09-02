import { describe, expect, it } from 'vitest';
import { writeCard, type Candidate } from './prompts';
import { fakeAnyApi, fakeLlm, noopLog } from './testing';
import { LINEAR_PROFILE } from './fixtures';

const candidates: Candidate[] = [
  { title: 'First thread', url: 'https://www.reddit.com/r/a/1', meta: 'r/a, 55k active this week' },
  { title: 'Second thread', url: 'https://www.reddit.com/r/b/2', meta: 'r/b, 2k active this week' },
  { title: 'Third thread', url: 'https://www.reddit.com/r/c/3' },
];

function ctx(replies: string[]) {
  const llm = fakeLlm(replies);
  return { llm, ctx: { profile: LINEAR_PROFILE, anyapi: fakeAnyApi({}), llm, log: noopLog } };
}

describe('writeCard', () => {
  it('maps the indexes the model picked back to the URLs the API returned', async () => {
    const { ctx: c } = ctx([
      JSON.stringify({
        headline: 'Two rooms worth showing up in',
        picks: [
          { index: 2, subtitle: 'Reply here first' },
          { index: 0, subtitle: 'Then this one' },
        ],
      }),
    ]);
    const card = await writeCard(c, { what: 'w', finding: 'f', candidates, minItems: 2, maxItems: 4 });

    expect(card.items.map((i) => i.url)).toEqual(['https://www.reddit.com/r/c/3', 'https://www.reddit.com/r/a/1']);
    expect(card.items[1]?.title).toBe('First thread');
    // The stat came from the API, so it survives whatever the model wrote.
    expect(card.items[1]?.meta).toBe('r/a, 55k active this week');
  });

  it('drops an index the model invented and a duplicate it repeated', async () => {
    const { ctx: c } = ctx([
      JSON.stringify({
        headline: 'Headline',
        picks: [
          { index: 99, subtitle: 'Does not exist' },
          { index: 1, subtitle: 'Real one' },
          { index: 1, subtitle: 'Same one again' },
          { index: 0, subtitle: 'Another real one' },
        ],
      }),
    ]);
    const card = await writeCard(c, { what: 'w', finding: 'f', candidates, minItems: 2, maxItems: 4 });

    expect(card.items).toHaveLength(2);
    expect(card.items.map((i) => i.title)).toEqual(['Second thread', 'First thread']);
  });

  it('never lets a URL the model wrote reach the card', async () => {
    const { ctx: c } = ctx([
      JSON.stringify({
        headline: 'Headline',
        picks: [
          { index: 0, subtitle: 'Go to https://evil.example.com now', url: 'https://evil.example.com' },
          { index: 1, subtitle: 'And here' },
        ],
      }),
    ]);
    const card = await writeCard(c, { what: 'w', finding: 'f', candidates, minItems: 2, maxItems: 4 });

    expect(card.items.map((i) => i.url)).toEqual(['https://www.reddit.com/r/a/1', 'https://www.reddit.com/r/b/2']);
  });

  it('retries once when the model returns too few usable picks', async () => {
    const { llm, ctx: c } = ctx([
      JSON.stringify({ headline: 'Headline', picks: [{ index: 42, subtitle: 'Nothing real' }] }),
      JSON.stringify({
        headline: 'Second try',
        picks: [
          { index: 0, subtitle: 'One' },
          { index: 1, subtitle: 'Two' },
        ],
      }),
    ]);
    const card = await writeCard(c, { what: 'w', finding: 'f', candidates, minItems: 2, maxItems: 4 });

    expect(llm.prompts).toHaveLength(2);
    expect(llm.prompts[1]?.user).toContain('usable picks');
    expect(card.headline).toBe('Second try');
    expect(card.modelCostUsd).toBeCloseTo(0.0002);
  });

  it('tops the card up from the data when the model is still short after the retry', async () => {
    const short = JSON.stringify({ headline: 'Headline', picks: [{ index: 0, subtitle: 'Only one' }] });
    const { ctx: c } = ctx([short, short]);
    const card = await writeCard(c, { what: 'w', finding: 'f', candidates, minItems: 3, maxItems: 4 });

    expect(card.items).toHaveLength(3);
    expect(card.items.map((i) => i.title)).toEqual(['First thread', 'Second thread', 'Third thread']);
  });

  it('strips the glyphs and the shouting the repo does not allow', async () => {
    const { ctx: c } = ctx([
      JSON.stringify({
        // Written as escapes so the banned glyphs are tested without living in the repo.
        headline: 'Reply now \u2014 it works!',
        note: 'They said \u201cyes\u201d \u{1F680}',
        picks: [
          { index: 0, subtitle: 'Do it!' },
          { index: 1, subtitle: 'Then this' },
        ],
      }),
    ]);
    const card = await writeCard(c, { what: 'w', finding: 'f', candidates, minItems: 2, maxItems: 4 });

    expect(card.headline).toBe('Reply now - it works.');
    expect(card.note).toBe('They said "yes"');
    expect(card.items[0]?.subtitle).toBe('Do it.');
  });

  it('gives up after one retry rather than looping on a broken model', async () => {
    const { llm, ctx: c } = ctx(['not json', 'still not json']);
    await expect(writeCard(c, { what: 'w', finding: 'f', candidates, minItems: 2, maxItems: 4 })).rejects.toThrow(
      'the writer could not produce a card',
    );
    expect(llm.prompts).toHaveLength(2);
  });
});
