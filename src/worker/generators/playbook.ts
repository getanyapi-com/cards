import type { CardSource } from '@shared/contract';
import type { CardGenerator, GeneratorContext } from './types';
import { CallBudget } from './budget';
import { redditThreadUrl } from './links';
import { clamp, compactNumber, relativeAge } from './text';
import { writeCard, type Candidate } from './prompts';
import { findRedditThreads } from './subreddits';
import { findXOpenings } from './x-openings';
import { findSearchPhrases } from './search-questions';
import { domainStrength } from './seo-audit';

// The ultra card buys nothing new. It reuses the cheapest rung of three common
// cards plus one domain lookup, then spends a single model call turning them
// into a week someone can actually work through. Each section carries its own
// budget so a deep ladder in one place cannot starve the rest.
const SECTION_CALLS = 2;

export const playbookGenerator: CardGenerator = {
  type: 'playbook',
  tier: 'ultra',
  applies: () => true,
  async generate(ctx: GeneratorContext) {
    const budgets = {
      reddit: new CallBudget(ctx.anyapi, SECTION_CALLS, ctx.log),
      x: new CallBudget(ctx.anyapi, SECTION_CALLS, ctx.log),
      search: new CallBudget(ctx.anyapi, SECTION_CALLS, ctx.log),
      seo: new CallBudget(ctx.anyapi, SECTION_CALLS, ctx.log),
    };
    const [reddit, tweets, phrases, strength] = await Promise.all([
      findRedditThreads(budgets.reddit, ctx.profile),
      findXOpenings(budgets.x, ctx.profile),
      findSearchPhrases(budgets.search, ctx.profile, SECTION_CALLS),
      domainStrength(budgets.seo, ctx.profile.domain),
    ]);
    const sources: CardSource[] = Object.values(budgets).flatMap((b) => b.sources);

    const candidates: Candidate[] = [];
    for (const post of reddit?.posts.slice(0, 3) ?? []) {
      candidates.push({
        title: `Reply in r/${post.subreddit}: ${clamp(post.title, 90)}`,
        url: redditThreadUrl(post.permalink),
        meta: `r/${post.subreddit}, ${post.numComments} comments`,
        context: `posted ${relativeAge(post.createdUtc)}${reddit?.rung === 'brand' ? ', mentions the brand' : ', about the problem'}`,
      });
    }
    for (const tweet of tweets?.tweets.slice(0, 3) ?? []) {
      candidates.push({
        title: `Reply on X to @${tweet.authorUsername ?? 'a poster'}: ${clamp(tweet.text.replace(/\s+/g, ' '), 90)}`,
        url: tweet.url,
        meta: tweet.createdUtc ? relativeAge(tweet.createdUtc) : 'recent',
        context: `${compactNumber(tweet.likeCount ?? 0)} likes`,
      });
    }
    for (const phrase of phrases?.phrases.slice(0, 3) ?? []) {
      candidates.push({
        title: `Write the page for "${phrase}"`,
        meta: 'Google Autocomplete',
        context: 'people are typing this today, so a page answering it has a reader waiting',
      });
    }
    if (strength) {
      candidates.push({
        title: `Domain rating ${Math.round(strength.domainRating)} with ${compactNumber(strength.referringDomains)} referring domains`,
        meta: `${compactNumber(strength.backlinks)} backlinks`,
        context: 'the link position any content step has to work from',
      });
    }

    if (candidates.length < 4) throw new Error('Not enough live signal on Reddit, X or Google to build a week of work.');

    const written = await writeCard(ctx, {
      what: 'a five step plan for one week, in order, each step pointing at one of these exact things',
      finding: [
        'These are the live openings we found today.',
        'Write five steps in the order someone should do them, Monday first, cheapest first.',
        'Each step names the thing it points at and says what to write or post.',
        'Use the title field for the step, starting with the day.',
      ].join(' '),
      candidates,
      minItems: 5,
      maxItems: 5,
      titleFromModel: true,
      facts: [
        reddit ? `Reddit signal came from the ${reddit.rung} search` : 'Reddit returned nothing usable',
        tweets ? `X signal came from the ${tweets.rung} search` : 'X returned nothing usable',
      ],
    });

    return { ...written, sources };
  },
};
