import type { CompanyProfile } from '@shared/contract';
import type { CardGenerator, GeneratorContext } from './types';
import type { RedditPost, RedditSearchOutput, SubredditDetailsOutput } from './shapes';
import { CallBudget } from './budget';
import { redditThreadUrl } from './links';
import { categoryTerms, compactNumber, relativeAge, unique } from './text';
import { writeCard, type Candidate } from './prompts';

export interface RedditFind {
  rung: 'domain' | 'brand' | 'category';
  query: string;
  posts: RedditPost[];
}

function usable(posts: RedditPost[]): RedditPost[] {
  return unique(
    posts.filter((p) => p.permalink && p.title && p.numComments >= 1),
    (p) => p.id,
  ).sort((a, b) => b.numComments + b.score / 10 - (a.numComments + a.score / 10));
}

// Brand first, then the problem, then a buying phrase. Whichever rung answers is
// reported back so the headline can say which one it was.
export async function findRedditThreads(budget: CallBudget, profile: CompanyProfile): Promise<RedditFind | undefined> {
  const rungs: Array<{ rung: RedditFind['rung']; query: string }> = [
    { rung: 'domain', query: `"${profile.domain}"` },
    { rung: 'brand', query: `"${profile.name}" ${categoryTerms(profile.category)}`.trim() },
    { rung: 'category', query: profile.keywords[0] ?? profile.category },
  ];
  for (const { rung, query } of rungs) {
    if (budget.remaining === 0) break;
    const out = await budget.run<RedditSearchOutput>('reddit.search', {
      query,
      sort: 'relevance',
      timeframe: 'year',
    });
    const posts = usable(out?.data?.posts ?? []);
    if (posts.length >= 2) return { rung, query, posts };
  }
  return undefined;
}

// The card promises "a subreddit where the audience asks for this", so the two
// most represented subreddits lead and each brings its own live thread.
function rankSubreddits(posts: RedditPost[]): string[] {
  const weight = new Map<string, number>();
  for (const post of posts) {
    if (!post.subreddit) continue;
    weight.set(post.subreddit, (weight.get(post.subreddit) ?? 0) + post.numComments + 5);
  }
  return [...weight.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

async function activeUsers(budget: CallBudget, names: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const name of names) {
    if (budget.remaining === 0) break;
    const details = await budget.run<SubredditDetailsOutput>('reddit.subreddit_details', { subreddit: name });
    const weekly = details?.data?.weeklyActiveUsers;
    if (details?.found && typeof weekly === 'number' && weekly > 0) out.set(name, weekly);
  }
  return out;
}

function finding(find: RedditFind, profile: CompanyProfile): string {
  if (find.rung === 'domain') return `Reddit threads that link or name ${profile.domain}.`;
  if (find.rung === 'brand') return `Reddit threads that name ${profile.name} in the context of ${profile.category}.`;
  return [
    `Nobody on Reddit has mentioned ${profile.name} yet.`,
    `These threads came from searching "${find.query}", so they are people with the problem, not people who know the brand.`,
    'Say that plainly in the headline.',
  ].join(' ');
}

export const subredditsGenerator: CardGenerator = {
  type: 'subreddits',
  tier: 'common',
  applies: () => true,
  async generate(ctx: GeneratorContext) {
    const budget = new CallBudget(ctx.anyapi, 3, ctx.log);
    const find = await findRedditThreads(budget, ctx.profile);
    if (!find) throw new Error('Reddit had nothing on this brand, this category, or these keywords.');

    const ranked = rankSubreddits(find.posts);
    const top = ranked.slice(0, 2);
    const active = await activeUsers(budget, top);

    // One thread per subreddit first, so the two picks cannot both be r/SaaS,
    // then the rest of the field for the model to choose from.
    const lead = top
      .map((name) => find.posts.find((p) => p.subreddit === name))
      .filter((p): p is RedditPost => Boolean(p));
    const rest = find.posts.filter((p) => !lead.includes(p)).slice(0, 4);
    const candidates: Candidate[] = [...lead, ...rest].map((post) => {
      const weekly = active.get(post.subreddit);
      const meta = [`r/${post.subreddit}`, weekly ? `${compactNumber(weekly)} active this week` : undefined]
        .filter(Boolean)
        .join(', ');
      return {
        title: post.title,
        url: redditThreadUrl(post.permalink),
        meta,
        context: `${post.numComments} comments, ${post.score} points, posted ${relativeAge(post.createdUtc)} by u/${post.author}`,
      };
    });

    const written = await writeCard(ctx, {
      what: 'two subreddits worth showing up in, with one live thread to reply to in each',
      finding: finding(find, ctx.profile),
      candidates,
      minItems: 2,
      maxItems: 4,
      facts: [`the busiest subreddits in these results are ${top.map((n) => `r/${n}`).join(' and ')}`],
    });

    return { ...written, sources: budget.sources };
  },
};
