import type { CompanyProfile } from '@shared/contract';
import type { CardGenerator, GeneratorContext } from './types';
import type { AutocompleteOutput, GoogleSearchOutput, SearchResult } from './shapes';
import { CallBudget } from './budget';
import { clamp, hostOf, sameSite, unique } from './text';
import { writeCard, type Candidate } from './prompts';

export interface AutocompleteFind {
  rung: 'category' | 'keyword' | 'brand';
  phrases: string[];
}

// Autocomplete is the cheapest honest read of demand there is: it is literally
// what other people finished typing.
export async function findSearchPhrases(
  budget: CallBudget,
  profile: CompanyProfile,
  maxCalls = 2,
): Promise<AutocompleteFind | undefined> {
  const rungs: Array<{ rung: AutocompleteFind['rung']; query: string }> = [
    { rung: 'category', query: profile.category },
    { rung: 'keyword', query: profile.keywords[0] ?? profile.category },
    { rung: 'brand', query: profile.name },
  ];
  const phrases: string[] = [];
  let rung: AutocompleteFind['rung'] = 'category';
  let calls = 0;
  for (const step of rungs) {
    if (budget.remaining === 0 || calls >= maxCalls) break;
    calls += 1;
    const out = await budget.run<AutocompleteOutput>('google.autocomplete', { query: step.query });
    const found = (out?.data?.suggestions ?? []).map((s) => s.value).filter(Boolean);
    if (found.length && phrases.length === 0) rung = step.rung;
    phrases.push(...found);
    if (phrases.length >= 8) break;
  }
  const clean = unique(
    phrases.map((p) => p.trim()).filter((p) => p.length > 2),
    (p) => p.toLowerCase(),
  );
  return clean.length ? { rung, phrases: clean } : undefined;
}

// The most specific suggestion is the one worth spending a search on: a long
// tail phrase tells you more about who is buying than a two word head term.
function mostSpecific(phrases: string[]): string {
  return [...phrases].sort((a, b) => b.split(/\s+/).length - a.split(/\s+/).length)[0] ?? phrases[0]!;
}

function whoRanks(results: SearchResult[], profile: CompanyProfile): string {
  const mine = results.find((r) => sameSite(hostOf(r.link), profile.domain));
  if (mine) return `you rank #${mine.position}`;
  for (const competitor of profile.competitors) {
    if (!competitor.domain) continue;
    const hit = results.find((r) => sameSite(hostOf(r.link), competitor.domain!));
    if (hit) return `${competitor.name} ranks #${hit.position}`;
  }
  const top = results[0];
  return top ? `no one you named ranks, ${hostOf(top.link)} does` : 'no one owns this yet';
}

export const searchQuestionsGenerator: CardGenerator = {
  type: 'search_questions',
  tier: 'common',
  applies: () => true,
  async generate(ctx: GeneratorContext) {
    const budget = new CallBudget(ctx.anyapi, 3, ctx.log);
    const find = await findSearchPhrases(budget, ctx.profile);

    // Last rung: if Google suggests nothing, read the page one instead and show
    // what already ranks for the category.
    if (!find) {
      const search = await budget.run<GoogleSearchOutput>('google.search', {
        query: ctx.profile.category,
        limit: 8,
      });
      const results = search?.data?.results ?? [];
      if (results.length < 2) throw new Error('Google returned no suggestions and no results for this category.');
      const written = await writeCard(ctx, {
        what: 'what Google already serves for this category',
        finding: `Google Autocomplete suggests nothing for "${ctx.profile.category}", so these are the pages that rank for it today. Say that in the headline.`,
        candidates: results.map((r) => ({
          title: r.title,
          url: r.link,
          meta: `#${r.position} ${hostOf(r.link)}`,
          context: clamp(r.snippet, 200),
        })),
        minItems: 4,
        maxItems: 6,
      });
      return { ...written, sources: budget.sources };
    }

    const probe = mostSpecific(find.phrases);
    const search = await budget.run<GoogleSearchOutput>('google.search', { query: probe, limit: 8 });
    const results = search?.data?.results ?? [];
    const ranking = results.length ? whoRanks(results, ctx.profile) : undefined;

    const candidates: Candidate[] = find.phrases.slice(0, 10).map((phrase) => {
      const checked = phrase === probe;
      return {
        title: phrase,
        url: checked ? results[0]?.link : undefined,
        meta: checked ? ranking : 'Google suggests this',
        context: checked && results[0] ? `top result today: ${results[0].title}` : undefined,
      };
    });

    const written = await writeCard(ctx, {
      what: 'the phrases buyers type into Google before they know this company exists',
      finding:
        find.rung === 'brand'
          ? `Autocomplete had nothing for the category, so these are completions of the brand name itself. Say that.`
          : `Google Autocomplete completions for the ${find.rung === 'category' ? 'category' : 'buying phrase'}.`,
      candidates,
      minItems: 4,
      maxItems: 6,
      facts: ranking ? [`for "${probe}", ${ranking}`] : [],
    });

    return { ...written, sources: budget.sources };
  },
};
