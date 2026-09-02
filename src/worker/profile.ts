import type { CardSource, CompanyProfile } from '@shared/contract';
import type { AnyApiClient } from './lib/anyapi';
import type { LlmClient } from './lib/llm';
import type { ScrapeOutput } from './generators/shapes';
import { logoCandidates, looksUnreadable, socialCandidates, type SocialCandidates } from './profile-html';
import { PROFILE_SYSTEM, buildProfileUser, groundProfile, profileSchema } from './profile-prompt';
import { clamp } from './generators/text';

// Everything a pack knows about a business comes from one page read plus one
// model call. If the page cannot be read there is no pack, so the failure is a
// named error with words a visitor can act on.
export class ProfileError extends Error {
  constructor(readonly reason: string) {
    super(reason);
    this.name = 'ProfileError';
  }
}

export interface ProfileResult {
  profile: CompanyProfile;
  sources: CardSource[];
  modelCostUsd: number;
  homepageHtml?: string;
  logoCandidates: string[];
}

export interface ProfileContext {
  anyapi: AnyApiClient;
  llm: LlmClient;
  log: (msg: string, data?: Record<string, unknown>) => void;
}

// The markdown the model reads. Big enough to cover a long landing page, small
// enough that the model call stays a rounding error against the data spend.
const MAX_MARKDOWN_CHARS = 6000;

interface Scrape {
  url: string;
  title: string;
  description: string;
  markdown: string;
  html: string;
}

// Both formats in one call: markdown is what the model reads, html is where the
// logo and the social links live. web.scrape charges per page, not per format.
async function scrapeOnce(ctx: ProfileContext, url: string, sources: CardSource[]): Promise<Scrape | undefined> {
  try {
    const result = await ctx.anyapi.run<ScrapeOutput>(
      'web.scrape',
      { url, formats: ['markdown', 'html'], onlyMainContent: false },
      { timeoutMs: 45_000 },
    );
    sources.push({ sku: 'web.scrape', costUsd: result.costUsd });
    const page = result.output?.data;
    if (!result.output?.found || !page) return undefined;
    const scrape: Scrape = {
      url: page.url || url,
      title: page.title ?? '',
      description: page.description ?? '',
      markdown: page.markdown ?? '',
      html: page.html ?? '',
    };
    if (looksUnreadable(scrape.title, scrape.markdown)) {
      ctx.log('scrape looked like a block page', { url, chars: scrape.markdown.length });
      return undefined;
    }
    return scrape;
  } catch (error) {
    ctx.log('scrape failed', { url, error: String(error) });
    return undefined;
  }
}

// One retry, and it is the retry that is actually worth making: a site that
// answers on www but not on the bare host, or the other way round.
function retryUrl(domain: string): string {
  return domain.startsWith('www.') ? `https://${domain.slice(4)}` : `https://www.${domain}`;
}

export function normalizeDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '');
}

async function describe(
  ctx: ProfileContext,
  domain: string,
  scrape: Scrape,
  social: SocialCandidates,
): Promise<{ profile: CompanyProfile; modelCostUsd: number }> {
  const user = buildProfileUser({
    domain,
    title: scrape.title,
    description: scrape.description,
    markdown: clamp(scrape.markdown, MAX_MARKDOWN_CHARS),
    social,
  });
  let modelCostUsd = 0;
  let lastError = '';
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const prompt = attempt === 0 ? user : `${user}\n\nYour last reply was rejected: ${lastError}\nReply with valid JSON.`;
    try {
      // The model's reasoning is charged against max_tokens, so this has to
      // cover thinking plus the profile JSON or the reply comes back truncated.
      const reply = await ctx.llm.json<unknown>({ system: PROFILE_SYSTEM, user: prompt, maxTokens: 2500 });
      modelCostUsd += reply.costUsd;
      return { profile: groundProfile(profileSchema.parse(reply.value), domain, social), modelCostUsd };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      ctx.log('profile draft rejected', { attempt, error: lastError });
    }
  }
  throw new ProfileError(`We read ${domain} but could not make sense of it. Try again in a minute.`);
}

export async function buildProfile(domain: string, ctx: ProfileContext): Promise<ProfileResult> {
  const host = normalizeDomain(domain);
  if (!host || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)) {
    throw new ProfileError(`"${domain}" does not look like a domain. Try something like acme.com.`);
  }
  const sources: CardSource[] = [];
  const scrape =
    (await scrapeOnce(ctx, `https://${host}`, sources)) ?? (await scrapeOnce(ctx, retryUrl(host), sources));
  if (!scrape) throw new ProfileError(`We could not read ${host}. Is it live?`);

  const social = socialCandidates(scrape.html);
  const { profile, modelCostUsd } = await describe(ctx, host, scrape, social);
  ctx.log('profile built', { domain: host, category: profile.category, keywords: profile.keywords.length });
  return {
    profile,
    sources,
    modelCostUsd,
    homepageHtml: scrape.html || undefined,
    logoCandidates: logoCandidates(scrape.html, scrape.url),
  };
}
