import type { CardGenerator, GeneratorContext } from './types';
import type {
  InstagramContactOutput,
  InstagramSearchOutput,
  TikTokContactOutput,
  TikTokUserSearchOutput,
  YouTubeSearchOutput,
} from './shapes';
import { CallBudget } from './budget';
import { instagramProfileUrl, tiktokProfileUrl } from './links';
import { clamp, compactNumber } from './text';
import { writeCard, type Candidate } from './prompts';

interface Creator {
  platform: 'tiktok' | 'instagram';
  handle: string;
  name: string;
  followers: number;
  bio?: string;
}

// Three contact lookups is the ceiling: an email is the expensive part of this
// card and a fourth address adds nothing a founder will act on today.
const MAX_CONTACT_CALLS = 3;

async function searchTikTok(budget: CallBudget, query: string): Promise<Creator[]> {
  const out = await budget.run<TikTokUserSearchOutput>('tiktok.search_users', { query });
  return (out?.data?.users ?? [])
    .filter((u) => u.handle)
    .map((u) => ({ platform: 'tiktok' as const, handle: u.handle, name: u.nickname || u.handle, followers: u.followers }));
}

async function searchInstagram(budget: CallBudget, query: string): Promise<Creator[]> {
  const out = await budget.run<InstagramSearchOutput>('instagram.search_profiles', { query });
  return (out?.data?.profiles ?? [])
    .filter((p) => p.handle && !p.private)
    .map((p) => ({
      platform: 'instagram' as const,
      handle: p.handle,
      name: p.displayName || p.handle,
      followers: p.followers,
      bio: p.bio,
    }));
}

// Reaches the creator's inbox where the platform publishes one. Everything here
// is an address the account owner chose to make public.
async function contactFor(budget: CallBudget, creator: Creator): Promise<string | undefined> {
  if (creator.platform === 'tiktok') {
    const out = await budget.run<TikTokContactOutput>('tiktok.profile_contact', { handle: creator.handle });
    return out?.data?.primaryEmail ?? out?.data?.emails?.[0]?.email;
  }
  const out = await budget.run<InstagramContactOutput>('instagram.profile_contact', { handle: creator.handle });
  return out?.data?.publicEmail ?? out?.data?.emails?.[0];
}

function profileUrl(creator: Creator): string | undefined {
  return creator.platform === 'tiktok' ? tiktokProfileUrl(creator.handle) : instagramProfileUrl(creator.handle);
}

export const ugcCreatorsGenerator: CardGenerator = {
  type: 'ugc_creators',
  tier: 'uncommon',
  applies: () => true,
  async generate(ctx: GeneratorContext) {
    const budget = new CallBudget(ctx.anyapi, 5, ctx.log);
    const query = ctx.profile.category;

    let creators = await searchTikTok(budget, query);
    let platformNote = 'TikTok';
    if (creators.length < 3) {
      creators = await searchInstagram(budget, query);
      platformNote = 'Instagram';
    }

    // Last rung: no creator accounts match the category, so show the videos that
    // do. No email, but a real channel making content a buyer already watches.
    if (creators.length < 3) {
      const out = await budget.run<YouTubeSearchOutput>('youtube.search', { query: `${query} review` });
      const videos = (out?.data?.videos ?? []).filter((v) => v.url).slice(0, 6);
      if (videos.length < 3) throw new Error('No TikTok, Instagram or YouTube creator covers this category.');
      const written = await writeCard(ctx, {
        what: 'creators whose audience is already the buyer for this category',
        finding: `No TikTok or Instagram account matches "${query}", so these are YouTube videos covering it. Say in the headline that these are channels, not contactable creator accounts.`,
        candidates: videos.map((v) => ({
          title: v.title,
          url: v.url,
          meta: `${v.channel}, ${compactNumber(v.views)} views`,
          context: `published ${v.publishedTime}`,
        })),
        minItems: 3,
        maxItems: 5,
      });
      return { ...written, sources: budget.sources };
    }

    const shortlist = creators.sort((a, b) => b.followers - a.followers).slice(0, 5);
    const emails = new Map<string, string>();
    for (const creator of shortlist.slice(0, MAX_CONTACT_CALLS)) {
      if (budget.remaining === 0) break;
      const email = await contactFor(budget, creator);
      if (email) emails.set(creator.handle, email);
    }

    const candidates: Candidate[] = shortlist.map((creator) => {
      const email = emails.get(creator.handle);
      return {
        title: creator.name,
        url: profileUrl(creator),
        meta: `${compactNumber(creator.followers)} followers on ${creator.platform}`,
        lockedSubtitle: email ? `Email ${email}` : undefined,
        context: creator.bio ? clamp(creator.bio.replace(/\s+/g, ' '), 160) : `@${creator.handle}`,
      };
    });

    const found = emails.size;
    const written = await writeCard(ctx, {
      what: 'creators to send a product to, with a way to reach them',
      finding:
        found > 0
          ? `${platformNote} accounts covering "${query}". ${found} of the ones we checked publish a contact email.`
          : `${platformNote} accounts covering "${query}". None of the ones we checked publish a contact email, so the profile is the way in. Say that in the headline.`,
      candidates,
      minItems: 3,
      maxItems: 5,
    });

    return { ...written, sources: budget.sources };
  },
};
