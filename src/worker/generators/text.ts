// Small text helpers shared by every generator. They exist so a card reads the
// same whichever source filled it, and so nothing a model wrote can smuggle in
// a glyph the repo bans.

const DASHES = /[\u2010-\u2015\u2212]/g;
const QUOTES = /[\u2018\u2019\u201a\u201b]/g;
const DQUOTES = /[\u201c\u201d\u201e\u201f]/g;
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}]/gu;

// Model output goes through here before it reaches a card. ASCII only, no
// emoji, no exclamation marks: the voice rule enforced in code, not in a prompt.
export function ascii(input: string): string {
  return input
    .replace(DASHES, '-')
    .replace(QUOTES, "'")
    .replace(DQUOTES, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u00a0/g, ' ')
    .replace(EMOJI, '')
    .replace(/!+/g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

// Cuts at the last word boundary, because a card that ends mid-word reads like
// a bug rather than a summary.
export function clamp(input: string, max: number): string {
  const s = input.trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, Math.max(0, max - 3));
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}...`;
}

// Feeds the model a readable age instead of an epoch it would have to reason about.
export function relativeAge(epochSeconds: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.round(now / 1000 - epochSeconds));
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))}m ago`;
  if (seconds < 86_400) return `${Math.round(seconds / 3600)}h ago`;
  if (seconds < 2_592_000) return `${Math.round(seconds / 86_400)}d ago`;
  return `${Math.round(seconds / 2_592_000)}mo ago`;
}

export function compactNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const n = Math.round(value);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}m`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}k`;
  return String(n);
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

// Two domains are the same site when their registrable-ish tail matches. Good
// enough to tell "is this our own page" from "is this a competitor's page".
export function sameSite(a: string, b: string): boolean {
  const x = a.replace(/^www\./, '').toLowerCase();
  const y = b.replace(/^www\./, '').toLowerCase();
  return x === y || x.endsWith(`.${y}`) || y.endsWith(`.${x}`);
}

export function unique<T>(values: T[], key: (value: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const value of values) {
    const k = key(value);
    if (k && seen.has(k)) continue;
    seen.add(k);
    out.push(value);
  }
  return out;
}

// Words that carry no search signal in a category phrase, so "issue tracking
// and project management tool" narrows to "issue tracking".
const FILLER = new Set([
  'a', 'an', 'the', 'and', 'or', 'for', 'of', 'to', 'in', 'on', 'with', 'that', 'your',
  'tool', 'tools', 'software', 'platform', 'app', 'apps', 'service', 'services',
  'company', 'solution', 'solutions', 'system', 'systems', 'saas', 'online',
]);

// A brand name on its own is a terrible search: "Linear" returns linear algebra
// and controller sensitivity. Pairing the name with the category words is what
// makes a brand-mention search return brand mentions.
export function categoryTerms(category: string, take = 2): string {
  const words = category
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !FILLER.has(w));
  return words.slice(0, take).join(' ');
}
