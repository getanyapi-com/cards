import type { CompanyProfile } from '@shared/contract';
import type { CardGenerator, GeneratorContext } from './types';
import type { Tweet, TwitterSearchOutput } from './shapes';
import { CallBudget } from './budget';
import { categoryTerms, clamp, compactNumber, relativeAge, unique } from './text';
import { writeCard, type Candidate } from './prompts';

export interface XFind {
  rung: 'brand' | 'problem' | 'domain';
  query: string;
  tweets: Tweet[];
}

// X ANDs bare terms, so a phrase we need intact is quoted and context words are
// left bare to narrow it. Replies are excluded because a support reply thread is
// not an opening, and this card kept surfacing the company's own support queue.
const X_FILTERS = 'lang:en -filter:retweets -filter:replies';

function xQuery(phrase: string, context = ''): string {
  return `"${phrase.replace(/"/g, '')}"${context ? ` ${context}` : ''} ${X_FILTERS}`;
}

function xAnyQuery(phrases: string[]): string {
  const quoted = phrases.filter(Boolean).map((t) => `"${t.replace(/"/g, '')}"`);
  return `(${quoted.join(' OR ')}) ${X_FILTERS}`;
}

function usable(tweets: Tweet[], profile: CompanyProfile): Tweet[] {
  const own = profile.social.x?.toLowerCase();
  // A post carrying the company's own support address is the company talking to
  // a customer, not an opening for the company.
  const supportAddress = `@${profile.domain.toLowerCase()}`;
  return unique(
    tweets.filter(
      (t) =>
        Boolean(t.url && t.text && t.text.length >= 40) &&
        !t.text.toLowerCase().includes(supportAddress) &&
        (!own || t.authorUsername?.toLowerCase() !== own),
    ),
    (t) => t.id,
  ).sort((a, b) => (b.createdUtc ?? 0) - (a.createdUtc ?? 0));
}

export async function findXOpenings(budget: CallBudget, profile: CompanyProfile): Promise<XFind | undefined> {
  const rungs: Array<{ rung: XFind['rung']; query: string }> = [
    { rung: 'brand', query: xQuery(profile.name, categoryTerms(profile.category)) },
    { rung: 'problem', query: xAnyQuery(profile.keywords.slice(0, 3)) },
    { rung: 'domain', query: xQuery(profile.domain) },
  ];
  for (const { rung, query } of rungs) {
    if (budget.remaining === 0) break;
    const out = await budget.run<TwitterSearchOutput>('twitter.search', {
      query,
      queryType: 'Latest',
      limit: 20,
    });
    const tweets = usable(out?.data?.items ?? [], profile);
    if (tweets.length >= 3) return { rung, query, tweets };
  }
  return undefined;
}

function finding(find: XFind, profile: CompanyProfile): string {
  if (find.rung !== 'problem') return `Recent posts on X that name ${profile.name} or ${profile.domain}.`;
  return [
    `No recent post on X names ${profile.name}.`,
    'These are people describing the problem in their own words right now, which is where a reply from the company would be natural.',
    'Say in the headline that these are problem posts, not brand mentions.',
  ].join(' ');
}

export const xOpeningsGenerator: CardGenerator = {
  type: 'x_openings',
  tier: 'common',
  applies: () => true,
  async generate(ctx: GeneratorContext) {
    const budget = new CallBudget(ctx.anyapi, 3, ctx.log);
    const find = await findXOpenings(budget, ctx.profile);
    if (!find) throw new Error('X had no recent posts about this brand, these keywords, or this category.');

    const candidates: Candidate[] = find.tweets.slice(0, 8).map((tweet) => {
      const age = tweet.createdUtc ? relativeAge(tweet.createdUtc) : 'recent';
      const handle = tweet.authorUsername ? `@${tweet.authorUsername}` : 'unknown author';
      return {
        title: clamp(tweet.text.replace(/\s+/g, ' '), 160),
        url: tweet.url,
        meta: `${handle}, ${age}`,
        context: `${compactNumber(tweet.likeCount ?? 0)} likes, ${compactNumber(tweet.replyCount ?? 0)} replies${tweet.isReply ? ', is a reply in a thread' : ''}`,
      };
    });

    const written = await writeCard(ctx, {
      what: 'recent X posts where a reply from this company would be welcome rather than spam',
      finding: finding(find, ctx.profile),
      candidates,
      minItems: 3,
      maxItems: 4,
      facts: [`the search was ${find.query}`],
    });

    return { ...written, sources: budget.sources };
  },
};
