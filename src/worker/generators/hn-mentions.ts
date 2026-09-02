import type { CompanyProfile } from '@shared/contract';
import type { CardGenerator, GeneratorContext } from './types';
import type { HackerNewsSearchOutput, HackerNewsStory } from './shapes';
import { CallBudget } from './budget';
import { hackerNewsItemUrl } from './links';
import { categoryTerms, compactNumber, relativeAge, unique } from './text';
import { writeCard, type Candidate } from './prompts';

export interface HackerNewsFind {
  rung: 'domain' | 'brand' | 'category';
  query: string;
  stories: HackerNewsStory[];
}

function usable(stories: HackerNewsStory[]): HackerNewsStory[] {
  return unique(
    stories.filter((s) => s.title && (s.comments > 0 || s.points > 2)),
    (s) => s.id,
  ).sort((a, b) => b.points + b.comments * 2 - (a.points + a.comments * 2));
}

export async function findHackerNews(
  budget: CallBudget,
  profile: CompanyProfile,
): Promise<HackerNewsFind | undefined> {
  const rungs: Array<{ rung: HackerNewsFind['rung']; query: string }> = [
    { rung: 'domain', query: profile.domain },
    { rung: 'brand', query: `${profile.name} ${categoryTerms(profile.category)}`.trim() },
    { rung: 'category', query: profile.keywords[0] ?? profile.category },
  ];
  for (const { rung, query } of rungs) {
    if (budget.remaining === 0) break;
    const out = await budget.run<HackerNewsSearchOutput>('hackernews.search', { query, tags: 'story' });
    const stories = usable(out?.data?.results ?? []);
    if (stories.length >= 2) return { rung, query, stories };
  }
  return undefined;
}

export const hnMentionsGenerator: CardGenerator = {
  type: 'hn_mentions',
  tier: 'common',
  applies: () => true,
  async generate(ctx: GeneratorContext) {
    const budget = new CallBudget(ctx.anyapi, 3, ctx.log);
    const find = await findHackerNews(budget, ctx.profile);
    if (!find) throw new Error('Hacker News has nothing on this brand, this category, or these keywords.');

    const candidates: Candidate[] = find.stories.slice(0, 8).map((story) => ({
      title: story.title,
      // The discussion, not the link: the comments are the part worth reading.
      url: hackerNewsItemUrl(story.id),
      meta: `${compactNumber(story.points)} points, ${compactNumber(story.comments)} comments`,
      context: `posted ${relativeAge(story.createdUtc)} by ${story.author}${story.url ? `, links to ${story.url}` : ''}`,
    }));

    const written = await writeCard(ctx, {
      what: 'Hacker News threads worth reading, and what the comments tell you',
      finding:
        find.rung !== 'category'
          ? `Hacker News threads that name ${ctx.profile.name} or link ${ctx.profile.domain}.`
          : `Hacker News has never discussed ${ctx.profile.name}. These threads are about "${find.query}" instead. Say that in the headline.`,
      candidates,
      minItems: 2,
      maxItems: 5,
    });

    return { ...written, sources: budget.sources };
  },
};
