import { z } from 'zod';
import type { CardItem } from '@shared/contract';
import type { GeneratorContext } from './types';
import { ascii, clamp } from './text';

// One candidate the model may choose. The model never writes a URL: it returns
// the index of a candidate and we map back to the URL the API gave us.
export interface Candidate {
  title: string;
  url?: string;
  meta?: string;
  context?: string; // extra text the model should read but the card will not show
  // A line the card must print exactly, such as an email address. When set, the
  // model's subtitle is dropped rather than risking a retyped address.
  lockedSubtitle?: string;
}

export interface CardSpec {
  what: string; // what this card is for, one line
  finding: string; // which rung of the ladder produced these, in plain words
  candidates: Candidate[];
  minItems: number;
  maxItems: number;
  // A plan step is prose, so the model names it. Every other card takes its
  // titles from the data and ignores anything the model writes here.
  titleFromModel?: boolean;
  facts?: string[]; // grounded extras the headline or note may use
}

export interface WrittenCard {
  headline: string;
  items: CardItem[];
  note?: string;
  modelCostUsd: number;
}

const draftSchema = z.object({
  headline: z.string().min(8),
  note: z.string().optional(),
  picks: z
    .array(
      z.object({
        index: z.number().int(),
        title: z.string().optional(),
        subtitle: z.string().min(3),
        meta: z.string().optional(),
      }),
    )
    .min(1),
});

export const VOICE = [
  'You write one trading card of real market intelligence for the owner of a business.',
  'Voice: direct, specific, second person, present tense. Short sentences. No hype, no emoji, no exclamation marks,',
  'no em dashes, no "unlock", "leverage", "game-changing", "in today\'s landscape".',
  'Never invent a fact, a name, a number or a URL. Everything you write must come from the data below.',
  'If the data is thin, say what it is plainly. An honest small finding beats a padded one.',
].join(' ');

// No character counts here on purpose. Asked for "under 140 characters" the
// configured model spends thousands of reasoning tokens counting letters and
// then runs out of budget before it writes anything. Length is enforced by
// clamp() after the reply arrives, where counting is free.
const FORMAT = [
  'Reply with JSON only, shaped exactly like this:',
  '{"headline": string, "note": string, "picks": [{"index": number, "subtitle": string, "meta": string}]}',
  'headline: one short sentence naming the single most useful thing here.',
  'When the note above says the obvious search found nothing, the headline says so.',
  'picks: choose the best candidates by their index. Do not repeat an index. Do not invent an index.',
  'subtitle: one short line saying what to do with that item or why it matters.',
  'title: only when the card asks for it. Otherwise leave it out and the item keeps its own name.',
  'meta: optional, a few words. It is used only when the candidate carries no stat of its own.',
  'note: optional, one or two sentences of advice grounded in these same candidates.',
  'Keep every line short. Do not count characters or words. Do not explain your choices outside the JSON.',
].join('\n');

// The whole candidate block is capped so a chatty provider payload can never
// push the prompt (and its cost) past what the card is worth.
const MAX_CANDIDATE_CHARS = 6000;

// Room for the model to think and still finish the JSON. See the note in writeCard.
const MAX_REPLY_TOKENS = 6000;

function renderCandidates(candidates: Candidate[]): string {
  const lines: string[] = [];
  let used = 0;
  for (const [i, c] of candidates.entries()) {
    const parts = [`[${i}] ${clamp(c.title, 180)}`];
    if (c.meta) parts.push(`stat: ${clamp(c.meta, 60)}`);
    if (c.url) parts.push(`url: ${clamp(c.url, 160)}`);
    if (c.context) parts.push(`context: ${clamp(c.context, 400)}`);
    const line = parts.join(' | ');
    if (used + line.length > MAX_CANDIDATE_CHARS) break;
    used += line.length;
    lines.push(line);
  }
  return lines.join('\n');
}

function buildUser(ctx: GeneratorContext, spec: CardSpec): string {
  const p = ctx.profile;
  const competitors = p.competitors.map((c) => c.name).join(', ') || 'none known';
  return [
    `Business: ${p.name} (${p.domain})`,
    `What they do: ${p.category}. They say: "${p.tagline}"`,
    `Who buys: ${p.audience}`,
    `Competitors: ${competitors}`,
    '',
    `Card: ${spec.what}`,
    `What the search found: ${spec.finding}`,
    spec.facts?.length ? `Also true: ${spec.facts.join('; ')}` : '',
    '',
    `Pick ${spec.minItems} to ${spec.maxItems} of these candidates:`,
    renderCandidates(spec.candidates),
    '',
    FORMAT,
  ]
    .filter(Boolean)
    .join('\n');
}

function toItems(spec: CardSpec, picks: z.infer<typeof draftSchema>['picks']): CardItem[] {
  const seen = new Set<number>();
  const items: CardItem[] = [];
  for (const pick of picks) {
    const candidate = spec.candidates[pick.index];
    if (!candidate || seen.has(pick.index)) continue;
    seen.add(pick.index);
    const title = spec.titleFromModel && pick.title ? pick.title : candidate.title;
    items.push({
      title: clamp(ascii(title), 120),
      subtitle: clamp(ascii(candidate.lockedSubtitle ?? pick.subtitle), 160),
      url: candidate.url,
      // The candidate's stat came from the API, so it wins over anything the
      // model wrote in its place.
      meta: clamp(ascii(candidate.meta ?? pick.meta ?? ''), 60) || undefined,
    });
    if (items.length === spec.maxItems) break;
  }
  return items;
}

// Tops the card up from the candidates the model skipped, so a lazy reply still
// produces a card with the promised number of things on it.
function topUp(spec: CardSpec, items: CardItem[]): CardItem[] {
  const used = new Set(items.map((i) => i.title));
  for (const candidate of spec.candidates) {
    if (items.length >= spec.minItems) break;
    const title = clamp(ascii(candidate.title), 120);
    if (used.has(title)) continue;
    used.add(title);
    items.push({
      title,
      subtitle: candidate.lockedSubtitle ? clamp(ascii(candidate.lockedSubtitle), 160) : undefined,
      url: candidate.url,
      meta: candidate.meta ? clamp(ascii(candidate.meta), 60) : undefined,
    });
  }
  return items;
}

export async function writeCard(ctx: GeneratorContext, spec: CardSpec): Promise<WrittenCard> {
  if (spec.candidates.length === 0) throw new Error('writeCard: no candidates');
  const user = buildUser(ctx, spec);
  let modelCostUsd = 0;
  let lastError = '';

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const prompt = attempt === 0 ? user : `${user}\n\nYour last reply was rejected: ${lastError}\nReply with valid JSON.`;
    try {
      // The configured model thinks before it answers and its reasoning is
      // charged against max_tokens, so a tight ceiling returns an empty string
      // rather than short JSON. Measured: a trivial prompt spent 236 reasoning
      // tokens, a full candidate list spends several times that.
      const reply = await ctx.llm.json<unknown>({ system: VOICE, user: prompt, maxTokens: MAX_REPLY_TOKENS + attempt * 1000 });
      modelCostUsd += reply.costUsd;
      const draft = draftSchema.parse(reply.value);
      const items = toItems(spec, draft.picks);
      if (items.length < spec.minItems && attempt === 0) {
        lastError = `you returned ${items.length} usable picks, ${spec.minItems} is the minimum`;
        continue;
      }
      return {
        headline: clamp(ascii(draft.headline), 140),
        items: topUp(spec, items),
        note: draft.note ? clamp(ascii(draft.note), 280) : undefined,
        modelCostUsd,
      };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      ctx.log('card write rejected', { attempt, error: lastError });
      if (attempt === 1) throw new Error(`the writer could not produce a card: ${lastError}`);
    }
  }
  throw new Error('the writer could not produce a card');
}
