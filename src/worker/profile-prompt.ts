import { z } from 'zod';
import type { CompanyProfile } from '@shared/contract';
import type { SocialCandidates } from './profile-html';

// One read of a home page has to answer everything the eleven cards need: what
// to call this business, what to search for, and who to compare it against.
export const PROFILE_SYSTEM = [
  'You read one company home page and describe the business for a market-research tool.',
  'Answer only from the page. Plain words, no marketing language, no em dashes, no emoji.',
  'category is what a stranger would call it, for example "email warmup tool" or "wedding photographer in Leeds".',
  'audience is who pays, for example "founders running cold outbound".',
  'keywords are 3 to 6 phrases a buyer types into Google before they know this company exists.',
  'They are buying phrases, not the brand name, and not questions about the brand.',
  'competitors: up to 3 real, named rivals you are confident exist. Give a domain only when you are sure of it.',
  'Give an empty list rather than a guess. isSaaS is true only for software sold as a subscription or usage plan.',
  'social: choose only from the handles listed as found on the page, or leave the field out.',
  'Reply with JSON only:',
  '{"name":string,"tagline":string,"category":string,"audience":string,',
  '"competitors":[{"name":string,"domain":string}],"keywords":[string],"isSaaS":boolean,',
  '"social":{"x":string,"linkedin":string}}',
].join('\n');

export const profileSchema = z.object({
  name: z.string().min(1).max(80),
  tagline: z.string().max(200).default(''),
  category: z.string().min(2).max(80),
  audience: z.string().min(2).max(120),
  competitors: z
    .array(z.object({ name: z.string().min(1).max(60), domain: z.string().max(80).optional() }))
    .max(3)
    .default([]),
  keywords: z.array(z.string().min(2).max(80)).min(1).max(6),
  isSaaS: z.boolean(),
  social: z
    .object({ x: z.string().max(40).optional(), linkedin: z.string().max(80).optional() })
    .default({}),
});

export type ProfileDraft = z.infer<typeof profileSchema>;

export function buildProfileUser(args: {
  domain: string;
  title: string;
  description: string;
  markdown: string;
  social: SocialCandidates;
}): string {
  return [
    `Domain: ${args.domain}`,
    `Page title: ${args.title}`,
    `Meta description: ${args.description}`,
    args.social.x.length ? `X handles linked on the page: ${args.social.x.join(', ')}` : '',
    args.social.linkedin.length ? `LinkedIn company slugs linked on the page: ${args.social.linkedin.join(', ')}` : '',
    '',
    'Page content:',
    args.markdown,
  ]
    .filter(Boolean)
    .join('\n');
}

// The model may only hand back a handle the page actually linked, and a
// competitor domain has to look like a domain before we search on it.
export function groundProfile(draft: ProfileDraft, domain: string, social: SocialCandidates): CompanyProfile {
  const pickedX = draft.social.x?.replace(/^@/, '');
  const pickedLi = draft.social.linkedin?.replace(/^.*linkedin\.com\/company\//i, '').replace(/\/$/, '');
  const isDomain = (value: string) => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(value);
  return {
    domain,
    name: draft.name.trim(),
    tagline: draft.tagline.trim(),
    category: draft.category.trim(),
    audience: draft.audience.trim(),
    competitors: draft.competitors
      .filter((c) => c.name.trim() && c.name.trim().toLowerCase() !== draft.name.trim().toLowerCase())
      .map((c) => ({
        name: c.name.trim(),
        domain: c.domain && isDomain(c.domain) ? c.domain.toLowerCase().replace(/^www\./, '') : undefined,
      })),
    keywords: draft.keywords.map((k) => k.trim()).filter(Boolean),
    isSaaS: draft.isSaaS,
    social: {
      x: pickedX && social.x.some((h) => h.toLowerCase() === pickedX.toLowerCase()) ? pickedX : undefined,
      linkedin:
        pickedLi && social.linkedin.some((h) => h.toLowerCase() === pickedLi.toLowerCase()) ? pickedLi : undefined,
    },
  };
}
