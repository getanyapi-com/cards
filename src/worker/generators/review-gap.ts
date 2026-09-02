import type { CompanyProfile } from '@shared/contract';
import type { CardGenerator, GeneratorContext } from './types';
import type {
  CapterraReviewsOutput,
  G2ReviewsOutput,
  GoogleSearchOutput,
  TrustpilotReviewsOutput,
} from './shapes';
import { CallBudget } from './budget';
import { capterraProductUrl, g2ProductSlug } from './links';
import { clamp, unique } from './text';
import { writeCard, type Candidate } from './prompts';

interface Complaint {
  quote: string;
  url?: string;
  who?: string;
  rating: number;
}

// A review site's own search is a page we would have to scrape; one Google
// search with a site: filter is cheaper and hands back the exact product URL.
async function findOn(budget: CallBudget, site: string, name: string): Promise<string | undefined> {
  const out = await budget.run<GoogleSearchOutput>('google.search', {
    query: `site:${site} "${name}" reviews`,
    limit: 5,
  });
  return (out?.data?.results ?? []).map((r) => r.link).find((link) => link.includes(site));
}

async function g2Complaints(budget: CallBudget, name: string): Promise<Complaint[]> {
  const link = await findOn(budget, 'g2.com', name);
  const slug = link ? g2ProductSlug(link) : undefined;
  if (!slug || budget.remaining === 0) return [];
  const out = await budget.run<G2ReviewsOutput>('g2.reviews', { product: slug, limit: 50, sortBy: 'lowest' });
  return (out?.data?.items ?? [])
    .filter((r) => r.dislikes?.trim())
    .map((r) => ({ quote: r.dislikes!, url: r.url, who: r.marketSegment, rating: r.rating }));
}

async function trustpilotComplaints(budget: CallBudget, subject: string): Promise<Complaint[]> {
  const out = await budget.run<TrustpilotReviewsOutput>('trustpilot.reviews', {
    company: subject,
    limit: 100,
    sortBy: 'recent',
  });
  return (out?.data?.items ?? [])
    .filter((r) => r.rating <= 3 && r.text?.trim())
    .map((r) => ({ quote: r.text, url: r.url, rating: r.rating }));
}

async function capterraComplaints(budget: CallBudget, name: string): Promise<Complaint[]> {
  const link = await findOn(budget, 'capterra.com', name);
  const product = link ? capterraProductUrl(link) : undefined;
  if (!product || budget.remaining === 0) return [];
  const out = await budget.run<CapterraReviewsOutput>('capterra.reviews', {
    product,
    limit: 25,
    sortBy: 'lowest',
  });
  return (out?.data?.items ?? [])
    .filter((r) => r.cons?.trim())
    .map((r) => ({ quote: r.cons!, url: r.productUrl, who: r.authorTitle, rating: r.rating }));
}

function ladder(budget: CallBudget, rival: { name: string; domain?: string }, isSaaS: boolean) {
  const b2b = [
    { site: 'G2', run: () => g2Complaints(budget, rival.name) },
    { site: 'Capterra', run: () => capterraComplaints(budget, rival.name) },
    { site: 'Trustpilot', run: () => trustpilotComplaints(budget, rival.domain ?? rival.name) },
  ];
  // Software buyers write on G2 and Capterra; everyone else writes on Trustpilot.
  return isSaaS ? b2b : [b2b[2]!, b2b[0]!, b2b[1]!];
}

export const reviewGapGenerator: CardGenerator = {
  type: 'review_gap',
  tier: 'uncommon',
  applies: (profile: CompanyProfile) => profile.competitors.length > 0,
  async generate(ctx: GeneratorContext) {
    const budget = new CallBudget(ctx.anyapi, 5, ctx.log);
    const rival = ctx.profile.competitors[0]!;
    const tried: string[] = [];

    for (const rung of ladder(budget, rival, ctx.profile.isSaaS)) {
      if (budget.remaining < 1) break;
      tried.push(rung.site);
      const complaints = unique(await rung.run(), (c) => c.quote.slice(0, 60).toLowerCase()).slice(0, 8);
      if (complaints.length < 2) continue;

      const candidates: Candidate[] = complaints.map((c) => ({
        title: clamp(c.quote.replace(/\s+/g, ' '), 170),
        url: c.url,
        meta: `${c.rating} stars${c.who ? `, ${clamp(c.who, 30)}` : ''}`,
      }));

      const written = await writeCard(ctx, {
        what: `what buyers say they dislike about ${rival.name}, in their own words`,
        finding: [
          `These are the lowest rated ${rung.site} reviews of ${rival.name}.`,
          'Find the complaint that repeats and name it in the headline.',
          'Quote only what is written here.',
        ].join(' '),
        candidates,
        minItems: 2,
        maxItems: 5,
      });
      return { ...written, sources: budget.sources };
    }
    throw new Error(`No review site we checked (${tried.join(', ')}) carries reviews of ${rival.name}.`);
  },
};
