// The one contract shared by the Worker, the card generators, and the app.
// Everything the browser can see lives here. Nothing here may carry a secret.

export type Tier = 'common' | 'uncommon' | 'rare' | 'ultra';

// The physical treatment of a card face. A tier picks its base finish and a
// separate roll can upgrade it one step (the "shiny" pull).
export type Finish = 'matte' | 'foil' | 'holo' | 'prism';

export type CardType =
  | 'subreddits' // two subreddits worth commenting in, with a live thread each
  | 'x_openings' // recent X posts where the brand has a natural reply
  | 'search_questions' // what people type into Google after the category
  | 'competitor_ads' // the ads a competitor is running right now
  | 'hn_mentions' // Hacker News threads about the problem or the brand
  | 'ugc_creators' // creators who cover the category, with contact email
  | 'competitor_engagers' // people reacting to or commenting on a competitor's LinkedIn posts
  | 'hiring_signals' // competitors' open roles, read as a strategy tell
  | 'review_gap' // what reviewers hate about the competitor
  | 'seo_audit' // domain authority, ranking keywords, backlink profile
  | 'playbook'; // the ultra: one combined plan built from several sources

export const TIER_ORDER: readonly Tier[] = ['common', 'uncommon', 'rare', 'ultra'];

export interface CardItem {
  title: string; // the thing itself: a subreddit, a post, a person, a keyword
  subtitle?: string; // one line of why it matters or what to do
  url?: string; // where to go; always a real URL that came from the data
  meta?: string; // a short stat: "42k members", "3h ago", "KD 12"
}

export interface CardSource {
  sku: string; // the AnyAPI SKU that produced the data, e.g. "reddit.search"
  costUsd: number;
}

export type CardStatus = 'pending' | 'generating' | 'done' | 'failed';

export interface Card {
  id: string;
  packId: string;
  slot: number; // 0-based position in the pack
  type: CardType;
  tier: Tier;
  finish: Finish;
  title: string; // the card name printed at the top, e.g. "Two subreddits"
  status: CardStatus;
  headline: string; // one sentence, the insight; empty until done
  items: CardItem[]; // 2 to 6 concrete things; empty until done
  note?: string; // one or two sentences of advice from the model
  sources: CardSource[]; // every paid call behind this card
  costUsd: number; // AnyAPI plus model spend for this card
  createdAt: string; // ISO
  completedAt?: string; // ISO
}

export interface Palette {
  primary: string; // hex, the brand color pulled from the favicon or logo
  secondary: string; // hex, the second color; derived when the logo has one hue
  ink: 'light' | 'dark'; // text color that reads on primary
  logoUrl?: string; // the image the palette came from, when there is one
}

export interface CompanyProfile {
  domain: string;
  name: string;
  tagline: string; // what they say they do, in their words, one line
  category: string; // what they are, in plain words: "email warmup tool"
  audience: string; // who buys it: "founders running cold outbound"
  competitors: Array<{ name: string; domain?: string }>; // up to 3
  keywords: string[]; // 3 to 6 search phrases a buyer would type
  isSaaS: boolean;
  social: { x?: string; linkedin?: string }; // handles or company slugs when the site links them
}

export type PackStatus = 'printing' | 'ready' | 'failed';

export interface Pack {
  id: string;
  domain: string;
  date: string; // YYYY-MM-DD in UTC; one pack per domain per date
  seed: number; // drives the pack art variation and the card roll
  status: PackStatus;
  palette: Palette;
  profile?: CompanyProfile; // absent while printing or when the site could not be read
  cards: Card[];
  totalCostUsd: number;
  failureReason?: string; // plain words for the visitor when status is failed
  createdAt: string;
  completedAt?: string;
}

// What the home grid and a domain's history need: no items, no profile.
export interface PackSummary {
  id: string;
  domain: string;
  name: string; // profile name, or the domain while printing
  date: string;
  seed: number;
  status: PackStatus;
  palette: Palette;
  cards: Array<Pick<Card, 'slot' | 'type' | 'tier' | 'finish' | 'title' | 'status'>>;
  createdAt: string;
}

export interface OpenPackRequest {
  domain: string;
  turnstileToken?: string;
}

export interface OpenPackResponse {
  pack: Pack;
  created: boolean; // false when today's pack already existed
}

export interface DomainResponse {
  domain: string;
  today?: Pack;
  history: PackSummary[]; // newest first, excluding today
}

export interface RecentResponse {
  packs: PackSummary[];
}

export interface StatusResponse {
  open: boolean; // false once the daily spend cap is hit
  spentTodayUsd: number;
  capUsd: number;
  packsToday: number;
}

// Server-sent events on GET /cards/api/packs/:id/events
export type PackEvent =
  | { type: 'pack'; pack: Pack } // the current full state, sent first and last
  | { type: 'profile'; profile: CompanyProfile; palette: Palette }
  | { type: 'card'; card: Card }
  | { type: 'failed'; reason: string };

export const CARDS_PER_PACK = 5;

export interface TierInfo {
  tier: Tier;
  label: string;
  odds: string; // plain words for the rarity table on the home page
}

export const TIERS: readonly TierInfo[] = [
  { tier: 'common', label: 'Common', odds: 'Every pack' },
  { tier: 'uncommon', label: 'Uncommon', odds: 'Most packs' },
  { tier: 'rare', label: 'Rare', odds: 'About 1 in 3 packs' },
  { tier: 'ultra', label: 'Ultra', odds: 'About 1 in 20 packs' },
];

export const CARD_TITLES: Record<CardType, string> = {
  subreddits: 'Two subreddits',
  x_openings: 'Open replies on X',
  search_questions: 'What they type into Google',
  competitor_ads: 'Your rival is running ads',
  hn_mentions: 'Hacker News is talking',
  ugc_creators: 'Creators to reach',
  competitor_engagers: 'Your rival’s LinkedIn audience',
  hiring_signals: 'Who they are hiring',
  review_gap: 'The review gap',
  seo_audit: 'SEO audit',
  playbook: 'The playbook',
};

export const CARD_TIER: Record<CardType, Tier> = {
  subreddits: 'common',
  x_openings: 'common',
  search_questions: 'common',
  competitor_ads: 'common',
  hn_mentions: 'common',
  ugc_creators: 'uncommon',
  competitor_engagers: 'uncommon',
  hiring_signals: 'uncommon',
  review_gap: 'uncommon',
  seo_audit: 'rare',
  playbook: 'ultra',
};
