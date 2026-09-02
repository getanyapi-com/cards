import type { CardGenerator, GeneratorContext } from './types';
import type { AhrefsBacklinksOutput, AhrefsKeywordsOutput, AhrefsOverviewOutput } from './shapes';
import { CallBudget } from './budget';
import { clamp, compactNumber, hostOf } from './text';
import { writeCard, type Candidate } from './prompts';

export interface DomainStrength {
  domain: string;
  domainRating: number;
  backlinks: number;
  referringDomains: number;
}

// ahrefs.overview answers for a domain or for the www host but not always for
// both, so the one retry is the other spelling of the same site.
export async function domainStrength(budget: CallBudget, domain: string): Promise<DomainStrength | undefined> {
  for (const url of [domain, `www.${domain}`]) {
    if (budget.remaining === 0) return undefined;
    const out = await budget.run<AhrefsOverviewOutput>('ahrefs.overview', { url, mode: 'subdomains' });
    const row = out?.data?.items?.[0];
    if (out?.found && row && typeof row.domainRating === 'number') {
      return {
        domain: row.domain || domain,
        domainRating: row.domainRating,
        backlinks: row.backlinks ?? 0,
        referringDomains: row.referringDomains ?? 0,
      };
    }
    if (domain.startsWith('www.')) return undefined;
  }
  return undefined;
}

interface KeywordRow {
  keyword: string;
  difficulty: number;
  domainsToRank: number;
}

// ahrefs.keywords prices one keyword per call and the lane that served our live
// runs charged its ceiling, so the card buys two keywords rather than three.
// Two is enough to name the easier one, which is all the card claims.
const KEYWORDS_PRICED = 2;

async function keywordRows(budget: CallBudget, keywords: string[]): Promise<KeywordRow[]> {
  const rows: KeywordRow[] = [];
  for (const keyword of keywords.slice(0, KEYWORDS_PRICED)) {
    if (budget.remaining <= 2) break;
    const out = await budget.run<AhrefsKeywordsOutput>('ahrefs.keywords', { keyword, country: 'us' });
    const row = out?.data?.items?.[0];
    if (row && typeof row.difficulty === 'number') {
      rows.push({ keyword: row.keyword || keyword, difficulty: row.difficulty, domainsToRank: row.referringDomainsToRank ?? 0 });
    }
  }
  return rows.sort((a, b) => a.difficulty - b.difficulty || a.domainsToRank - b.domainsToRank);
}

export const seoAuditGenerator: CardGenerator = {
  type: 'seo_audit',
  tier: 'rare',
  applies: () => true,
  async generate(ctx: GeneratorContext) {
    const budget = new CallBudget(ctx.anyapi, 8, ctx.log);
    const mine = await domainStrength(budget, ctx.profile.domain);
    const keywords = await keywordRows(budget, ctx.profile.keywords);

    const backlinksOut = await budget.run<AhrefsBacklinksOutput>('ahrefs.backlinks', {
      url: ctx.profile.domain,
      mode: 'subdomains',
    });
    const strongest = [...(backlinksOut?.data?.items ?? [])]
      .filter((b) => b.urlFrom)
      .sort((a, b) => (b.domainRating ?? 0) - (a.domainRating ?? 0))[0];

    const rivalDomain = ctx.profile.competitors.find((c) => c.domain)?.domain;
    const rival = rivalDomain && budget.remaining > 0 ? await domainStrength(budget, rivalDomain) : undefined;

    const candidates: Candidate[] = [];
    if (mine) {
      candidates.push({
        title: `Domain rating ${Math.round(mine.domainRating)} for ${mine.domain}`,
        meta: `${compactNumber(mine.referringDomains)} referring domains`,
        context: `${compactNumber(mine.backlinks)} backlinks in total`,
      });
    }
    const easiest = keywords[0];
    if (easiest) {
      candidates.push({
        title: easiest.keyword,
        meta: `difficulty ${easiest.difficulty}, ${easiest.domainsToRank} domains to rank`,
        context: 'the easiest of the keywords this business would want, by Ahrefs difficulty',
      });
    }
    for (const row of keywords.slice(1)) {
      candidates.push({
        title: row.keyword,
        meta: `difficulty ${row.difficulty}, ${row.domainsToRank} domains to rank`,
      });
    }
    if (strongest) {
      candidates.push({
        title: clamp(strongest.title || strongest.anchor || hostOf(strongest.urlFrom), 110),
        url: strongest.urlFrom,
        meta: `strongest link, DR ${Math.round(strongest.domainRating ?? 0)}`,
        context: strongest.anchor ? `anchor text: ${clamp(strongest.anchor, 80)}` : undefined,
      });
    }
    if (rival) {
      candidates.push({
        title: `${rival.domain} sits at domain rating ${Math.round(rival.domainRating)}`,
        meta: `${compactNumber(rival.referringDomains)} referring domains`,
        context: mine ? `compared with ${Math.round(mine.domainRating)} for ${mine.domain}` : undefined,
      });
    }

    if (candidates.length < 2) throw new Error('Ahrefs has no rating, keyword or backlink data for this domain.');

    const gap = mine && rival ? Math.round(rival.domainRating - mine.domainRating) : undefined;
    const written = await writeCard(ctx, {
      what: 'the state of this domain in search, and the one move that follows from it',
      finding: mine
        ? 'Ahrefs data for this domain, its keywords and its backlinks. The headline states the single most useful finding here and nothing else.'
        : 'Ahrefs has no rating for this domain, which usually means it is new or has almost no links. Say that plainly in the headline.',
      candidates,
      minItems: 2,
      maxItems: 5,
      facts: [
        gap === undefined ? '' : gap > 0 ? `the rival is ${gap} rating points ahead` : `this domain is ${Math.abs(gap)} points ahead of the rival`,
        keywords.length === 0 ? 'Ahrefs returned no difficulty for any of the profile keywords' : '',
      ].filter(Boolean),
    });

    return { ...written, sources: budget.sources };
  },
};
