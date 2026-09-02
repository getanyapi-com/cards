import type { Card, CardType, DomainResponse, Finish, Pack, Tier } from '@shared/contract';
import { CARD_TIER, CARD_TITLES } from '@shared/contract';

// A pack that never touches the server, for judging the art and the unboxing
// by eye in development: /cards/demo.example?demo=1. Not shipped in production
// builds; api.ts only consults it under import.meta.env.DEV.
const NOW = new Date().toISOString();
const DATE = NOW.slice(0, 10);

function card(slot: number, type: CardType, finish: Finish, headline: string, items: Card['items'], note?: string): Card {
  const tier: Tier = CARD_TIER[type];
  return {
    id: `demo-${slot}`,
    packId: 'demo',
    slot,
    type,
    tier,
    finish,
    title: CARD_TITLES[type],
    status: 'done',
    headline,
    items,
    note,
    sources: [{ sku: 'reddit.search', costUsd: 0.004 }, { sku: 'reddit.subreddit_details', costUsd: 0.002 }],
    costUsd: 0.0071,
    createdAt: NOW,
    completedAt: NOW,
  };
}

export const DEMO_PACK: Pack = {
  id: 'demo',
  domain: 'demo.example',
  date: DATE,
  seed: 1337,
  status: 'ready',
  palette: { primary: '#5b3df5', secondary: '#1b1040', ink: 'light' },
  profile: {
    domain: 'demo.example',
    name: 'Demo',
    tagline: 'Email warmup that lands in the inbox.',
    category: 'email deliverability tool',
    audience: 'founders running cold outbound',
    competitors: [{ name: 'Warmbox', domain: 'warmbox.ai' }],
    keywords: ['email warmup', 'deliverability tool', 'cold email tool'],
    isSaaS: true,
    social: {},
  },
  cards: [
    card(0, 'subreddits', 'matte', 'Nobody on Reddit has said your name yet, but two rooms ask for this every week.', [
      { title: 'r/coldemail', subtitle: 'Weekly "which warmup tool" threads with no clear winner.', url: 'https://reddit.com/r/coldemail', meta: '48k members' },
      { title: 'r/Emailmarketing', subtitle: 'Deliverability questions get 30+ replies.', url: 'https://reddit.com/r/Emailmarketing', meta: '110k members' },
    ]),
    card(1, 'x_openings', 'foil', 'Three founders complained about inbox placement this week and nobody answered them.', [
      { title: '@saasfounder: "our warmup tool just bricked our domain"', url: 'https://x.com', meta: '3h ago' },
      { title: '@growthlead: "anyone actually landing in Gmail primary?"', url: 'https://x.com', meta: '9h ago' },
      { title: '@ops_amy: "switching warmup tools again"', url: 'https://x.com', meta: '1d ago' },
    ]),
    card(2, 'competitor_ads', 'matte', 'Warmbox is buying "email warmup" on Google with a free-trial hook you do not have.', [
      { title: '"Warm up your inbox in 7 days"', subtitle: 'Google Search ad, running 21 days.', url: 'https://adstransparency.google.com', meta: 'Google' },
      { title: '"Stop landing in spam"', subtitle: 'Meta feed ad, 3 variants.', url: 'https://www.facebook.com/ads/library', meta: 'Meta' },
    ]),
    card(3, 'ugc_creators', 'holo', 'Four YouTubers reviewed warmup tools this quarter and two publish their email.', [
      { title: 'Lead Gen Jay', subtitle: 'jay@example.com', url: 'https://youtube.com', meta: '210k subs' },
      { title: 'Outbound Ops', subtitle: 'hello@example.com', url: 'https://youtube.com', meta: '64k subs' },
      { title: 'Cold Email Wizard', url: 'https://youtube.com', meta: '388k subs' },
      { title: 'The SDR Show', url: 'https://youtube.com', meta: '22k subs' },
    ]),
    card(4, 'seo_audit', 'prism', 'You rank 14th for "email warmup" and the page above you has half your backlinks.', [
      { title: 'Domain rating 31', subtitle: '1.9k monthly organic visits', meta: 'DR 31' },
      { title: '"email warmup tool" is winnable', subtitle: '2.4k searches, difficulty 18', meta: 'KD 18' },
      { title: 'Strongest backlink: producthunt.com', url: 'https://producthunt.com', meta: 'DR 91' },
      { title: 'Warmbox: DR 44', subtitle: 'The gap is 13 points and mostly guest posts.', meta: 'rival' },
    ], 'Write the comparison page first; it is the cheapest rank you can buy this month.'),
  ],
  totalCostUsd: 0.0355,
  createdAt: NOW,
  completedAt: NOW,
};

export const DEMO_DOMAIN: DomainResponse = { domain: 'demo.example', today: DEMO_PACK, history: [] };
