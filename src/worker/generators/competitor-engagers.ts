import type { CompanyProfile } from '@shared/contract';
import type { CardGenerator, GeneratorContext } from './types';
import type {
  GoogleSearchOutput,
  LinkedInCommentsOutput,
  LinkedInPost,
  LinkedInPostsOutput,
  LinkedInReactionsOutput,
} from './shapes';
import { CallBudget } from './budget';
import { linkedInCompanyUrl } from './links';
import { clamp, compactNumber, relativeAge, unique } from './text';
import { writeCard, type Candidate } from './prompts';

interface Person {
  name: string;
  position?: string;
  url?: string;
  why: string;
}

function engagement(post: LinkedInPost): number {
  return (post.engagement?.likes ?? 0) + (post.engagement?.comments ?? 0) * 3;
}

// The profile knows a competitor's name, not its LinkedIn slug, so one Google
// search buys the slug for a tenth of a cent before any LinkedIn call is made.
async function resolveCompany(budget: CallBudget, name: string): Promise<string | undefined> {
  const out = await budget.run<GoogleSearchOutput>('google.search', {
    query: `site:linkedin.com/company "${name}"`,
    limit: 5,
  });
  for (const result of out?.data?.results ?? []) {
    const url = linkedInCompanyUrl(result.link);
    if (url) return url;
  }
  return undefined;
}

async function peopleFor(budget: CallBudget, postUrl: string): Promise<Person[]> {
  const reactions = await budget.run<LinkedInReactionsOutput>('linkedin.post_reactions', { url: postUrl, limit: 40 });
  const reactors: Person[] = (reactions?.data?.items ?? [])
    .filter((r) => r.actor?.name)
    .map((r) => ({
      name: r.actor.name,
      position: r.actor.position,
      url: r.actor.linkedinUrl,
      why: `reacted ${r.reactionType.toLowerCase()}`,
    }));
  if (reactors.length >= 4 || budget.remaining === 0) return reactors;

  const comments = await budget.run<LinkedInCommentsOutput>('linkedin.post_comments', { url: postUrl, limit: 40 });
  const commenters: Person[] = (comments?.data?.items ?? [])
    .filter((c) => c.actor?.name)
    .map((c) => ({
      name: c.actor?.name ?? '',
      position: c.actor?.position,
      url: c.actor?.linkedinUrl ?? c.url,
      why: `commented: ${clamp(c.commentary.replace(/\s+/g, ' '), 120)}`,
    }));
  return unique([...reactors, ...commenters], (p) => p.name.toLowerCase());
}

export const competitorEngagersGenerator: CardGenerator = {
  type: 'competitor_engagers',
  tier: 'uncommon',
  // Without a named rival there is no audience to borrow, so the roll skips this card.
  applies: (profile: CompanyProfile) => profile.competitors.length > 0,
  async generate(ctx: GeneratorContext) {
    const budget = new CallBudget(ctx.anyapi, 5, ctx.log);

    let companyUrl: string | undefined;
    let competitorName = '';
    for (const competitor of ctx.profile.competitors.slice(0, 2)) {
      if (budget.remaining < 3) break;
      companyUrl = await resolveCompany(budget, competitor.name);
      if (companyUrl) {
        competitorName = competitor.name;
        break;
      }
    }
    if (!companyUrl) throw new Error('None of the named rivals has a LinkedIn company page we could find.');

    const posts = await budget.run<LinkedInPostsOutput>('linkedin.company_posts', {
      url: companyUrl,
      limit: 10,
      postedLimit: '6months',
      includeReposts: false,
    });
    const best = [...(posts?.data?.items ?? [])].filter((p) => p.url).sort((a, b) => engagement(b) - engagement(a))[0];
    if (!best) throw new Error(`${competitorName} has posted nothing on LinkedIn in the last six months.`);

    const people = await peopleFor(budget, best.url);
    if (people.length < 2) throw new Error(`Nobody visible reacted to or commented on ${competitorName}'s last post.`);

    const topic = clamp(best.text.replace(/\s+/g, ' '), 140);
    const candidates: Candidate[] = people.slice(0, 10).map((person) => ({
      title: person.name,
      url: person.url,
      meta: person.position ? clamp(person.position, 60) : undefined,
      context: person.why,
    }));

    const written = await writeCard(ctx, {
      what: "the people who raised their hand at a rival's post, and why each one is worth a message",
      finding: [
        `${compactNumber((best.engagement?.likes ?? 0) + (best.engagement?.comments ?? 0))} people engaged with ${competitorName}'s post from ${relativeAge(best.createdUtc)}.`,
        `The post said: "${topic}".`,
        `Name ${competitorName} and the topic in the headline.`,
      ].join(' '),
      candidates,
      minItems: 4,
      maxItems: 6,
      facts: [`the post is at ${best.url}`],
    });

    return { ...written, sources: budget.sources };
  },
};
