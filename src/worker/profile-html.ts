import { absoluteUrl } from './generators/links';
import { unique } from './generators/text';

// Reads the three things a home page reliably carries: the images that could be
// a logo, the social accounts it links, and whether we got the page at all or a
// bot wall wearing its clothes. Regex rather than a parser because a Worker has
// no DOM and we only ever want attributes, never structure.

const BLOCK_SIGNS = [
  'just a moment',
  'attention required',
  'verify you are human',
  'enable javascript and cookies',
  'checking your browser',
  'access denied',
  'are you a robot',
  '403 forbidden',
  'request blocked',
  'ddos protection by',
];

// A page is unusable when there is nothing to read or when what we got back is
// the challenge page rather than the site.
export function looksUnreadable(title: string, markdown: string): boolean {
  const body = markdown.trim();
  if (body.length < 200) return true;
  const haystack = `${title} ${body.slice(0, 1200)}`.toLowerCase();
  return BLOCK_SIGNS.some((sign) => haystack.includes(sign)) && body.length < 4000;
}

function attr(tag: string, name: string): string | undefined {
  const match = new RegExp(`${name}\\s*=\\s*["']([^"']+)["']`, 'i').exec(tag);
  return match?.[1];
}

function tags(html: string, name: string): string[] {
  return html.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) ?? [];
}

// apple-touch-icon first, then og:image, then any img that calls itself a logo:
// the order the palette wants, best square mark first.
export function logoCandidates(html: string, baseUrl: string): string[] {
  const out: string[] = [];
  for (const tag of tags(html, 'link')) {
    const rel = attr(tag, 'rel')?.toLowerCase() ?? '';
    if (!rel.includes('apple-touch-icon')) continue;
    const href = attr(tag, 'href');
    if (href) out.push(href);
  }
  for (const tag of tags(html, 'meta')) {
    const key = (attr(tag, 'property') ?? attr(tag, 'name') ?? '').toLowerCase();
    if (key !== 'og:image' && key !== 'twitter:image') continue;
    const content = attr(tag, 'content');
    if (content) out.push(content);
  }
  for (const tag of tags(html, 'img')) {
    const src = attr(tag, 'src') ?? attr(tag, 'data-src');
    const alt = attr(tag, 'alt') ?? '';
    if (!src) continue;
    if (!/logo/i.test(src) && !/logo/i.test(alt)) continue;
    out.push(src);
  }
  const absolute = out
    .map((href) => absoluteUrl(href, baseUrl))
    .filter((url): url is string => Boolean(url) && !url!.startsWith('data:'));
  return unique(absolute, (url) => url).slice(0, 8);
}

export interface SocialCandidates {
  x: string[]; // handles without the @
  linkedin: string[]; // company slugs
}

const X_SKIP = new Set(['share', 'intent', 'home', 'i', 'search', 'hashtag', 'privacy', 'tos']);

export function socialCandidates(html: string): SocialCandidates {
  const x: string[] = [];
  const linkedin: string[] = [];
  const hrefs = html.match(/href\s*=\s*["']([^"']+)["']/gi) ?? [];
  for (const raw of hrefs) {
    const href = raw.replace(/^href\s*=\s*["']/i, '').replace(/["']$/, '');
    const xMatch = /(?:twitter|x)\.com\/(?:#!\/)?@?([A-Za-z0-9_]{1,15})(?:[/?#]|$)/i.exec(href);
    if (xMatch?.[1] && !X_SKIP.has(xMatch[1].toLowerCase())) x.push(xMatch[1]);
    const liMatch = /linkedin\.com\/company\/([A-Za-z0-9_.-]+)/i.exec(href);
    if (liMatch?.[1]) linkedin.push(liMatch[1]);
  }
  return {
    x: unique(x, (h) => h.toLowerCase()).slice(0, 5),
    linkedin: unique(linkedin, (h) => h.toLowerCase()).slice(0, 5),
  };
}
