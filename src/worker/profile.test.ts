import { describe, expect, it } from 'vitest';
import { buildProfile, ProfileError, normalizeDomain } from './profile';
import { logoCandidates, looksUnreadable, socialCandidates } from './profile-html';
import { fakeAnyApi, fakeLlm, noopLog, type SkuReply } from './generators/testing';
import { BLOCK_PAGE_MARKDOWN, LINEAR_HTML, LINEAR_MARKDOWN } from './generators/fixtures';

const page = (markdown: string, html = LINEAR_HTML): SkuReply => ({
  output: { found: true, data: { url: 'https://linear.app', title: 'Linear', description: 'x', markdown, html } },
  costUsd: 0.0007,
});

const GOOD_DRAFT = JSON.stringify({
  name: 'Linear',
  tagline: 'The system for product development',
  category: 'issue tracking tool',
  audience: 'software teams',
  competitors: [{ name: 'Jira', domain: 'atlassian.com' }, { name: 'Ghost', domain: 'not a domain' }],
  keywords: ['issue tracking software', 'jira alternative'],
  isSaaS: true,
  social: { x: 'linear', linkedin: 'someone-elses-slug' },
});

describe('buildProfile', () => {
  it('reads the page and grounds every claim the model makes', async () => {
    const anyapi = fakeAnyApi({ 'web.scrape': [page(LINEAR_MARKDOWN)] });
    const result = await buildProfile('https://www.linear.app/', { anyapi, llm: fakeLlm([GOOD_DRAFT]), log: noopLog });

    expect(result.profile.domain).toBe('linear.app');
    expect(result.profile.name).toBe('Linear');
    // A competitor domain that is not a domain is dropped, the name is kept.
    expect(result.profile.competitors).toEqual([
      { name: 'Jira', domain: 'atlassian.com' },
      { name: 'Ghost', domain: undefined },
    ]);
    // The page links x.com/linear, so that handle stands; it never linked the
    // LinkedIn slug the model returned, so that one is dropped.
    expect(result.profile.social).toEqual({ x: 'linear', linkedin: undefined });
    expect(result.sources).toEqual([{ sku: 'web.scrape', costUsd: 0.0007 }]);
    expect(result.logoCandidates[0]).toBe('https://linear.app/static/apple-touch-icon.png?v=2');
  });

  it('retries the other spelling of the host when the first read is a bot wall', async () => {
    const anyapi = fakeAnyApi({ 'web.scrape': [page(BLOCK_PAGE_MARKDOWN), page(LINEAR_MARKDOWN)] });
    const result = await buildProfile('linear.app', { anyapi, llm: fakeLlm([GOOD_DRAFT]), log: noopLog });

    expect(anyapi.calls.map((c) => c.input.url)).toEqual(['https://linear.app', 'https://www.linear.app']);
    expect(result.sources).toHaveLength(2);
  });

  it('gives the visitor a plain reason when the site cannot be read at all', async () => {
    const anyapi = fakeAnyApi({ 'web.scrape': [new Error('502'), new Error('502')] });
    await expect(buildProfile('nope.com', { anyapi, llm: fakeLlm(['{}']), log: noopLog })).rejects.toThrow(
      'We could not read nope.com. Is it live?',
    );
    await expect(
      buildProfile('nope.com', { anyapi: fakeAnyApi({ 'web.scrape': [new Error('x')] }), llm: fakeLlm(['{}']), log: noopLog }),
    ).rejects.toBeInstanceOf(ProfileError);
  });

  it('retries the model once with the validation error before giving up', async () => {
    const anyapi = fakeAnyApi({ 'web.scrape': [page(LINEAR_MARKDOWN)] });
    const llm = fakeLlm(['{"name": "Linear"}', GOOD_DRAFT]);
    const result = await buildProfile('linear.app', { anyapi, llm, log: noopLog });

    expect(llm.prompts).toHaveLength(2);
    expect(llm.prompts[1]?.user).toContain('Your last reply was rejected');
    expect(result.profile.keywords).toHaveLength(2);
  });

  it('refuses something that is not a domain before spending anything', async () => {
    const anyapi = fakeAnyApi({});
    await expect(buildProfile('not a domain', { anyapi, llm: fakeLlm(['{}']), log: noopLog })).rejects.toThrow(
      'does not look like a domain',
    );
    expect(anyapi.calls).toHaveLength(0);
  });
});

describe('reading the home page', () => {
  it('orders logo candidates apple-touch-icon, og:image, then anything called a logo', () => {
    expect(logoCandidates(LINEAR_HTML, 'https://linear.app')).toEqual([
      'https://linear.app/static/apple-touch-icon.png?v=2',
      'https://linear.app/static/og/homepage.jpg',
      'https://linear.app/static/brand/logo-dark.svg',
    ]);
  });

  it('takes only the social accounts the page actually links', () => {
    expect(socialCandidates(LINEAR_HTML)).toEqual({ x: ['linear'], linkedin: ['linearapp'] });
  });

  it('knows a bot wall from a page, and a stub from both', () => {
    expect(looksUnreadable('Just a moment', BLOCK_PAGE_MARKDOWN)).toBe(true);
    expect(looksUnreadable('Linear', LINEAR_MARKDOWN)).toBe(false);
    expect(looksUnreadable('Linear', 'too short')).toBe(true);
  });
});

describe('normalizeDomain', () => {
  it('strips the scheme, the www and the path', () => {
    expect(normalizeDomain('  HTTPS://WWW.Linear.app/pricing?x=1 ')).toBe('linear.app');
  });
});
