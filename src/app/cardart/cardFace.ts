import type { Card, Palette } from '@shared/contract';
import { mix, rgba } from './color';
import { drawWordmark } from './mark';
import { drawPattern } from './pattern';
import { FONT_STACK, MONO_STACK, ensureFonts, fitText, roundRect, wrapText } from './text';
import { FINISH_LABEL, TIER_STYLE, drawGem } from './tierStyle';

export const CARD_W = 750;
export const CARD_H = 1050;

export interface CardFaceInput {
  card: Card;
  palette: Palette;
  companyName: string;
  seed: number;
}

export interface CardFaceArt {
  color: HTMLCanvasElement;
  // White where the surface is foil (frame, gem, headline, mark); the shader
  // lights those areas with the metallic band and leaves the rest matte.
  mask: HTMLCanvasElement;
}

const PAD = 52;

export async function paintCardFace(input: CardFaceInput): Promise<CardFaceArt> {
  await ensureFonts();
  const { card, palette } = input;
  const tier = TIER_STYLE[card.tier];
  const color = document.createElement('canvas');
  const mask = document.createElement('canvas');
  color.width = mask.width = CARD_W;
  color.height = mask.height = CARD_H;
  const ctx = color.getContext('2d')!;
  const mctx = mask.getContext('2d')!;
  mctx.fillStyle = '#000';
  mctx.fillRect(0, 0, CARD_W, CARD_H);

  // Ground: near-black with the company's secondary breathing in from the top.
  const g = ctx.createLinearGradient(0, 0, 0, CARD_H);
  g.addColorStop(0, mix(palette.secondary, '#0b0b0e', 0.35));
  g.addColorStop(0.45, '#101014');
  g.addColorStop(1, '#0b0b0e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  drawPattern(ctx, CARD_W, CARD_H, input.seed + card.slot * 7919, 'rgba(255,255,255,1)');

  // Frame in the company primary, with a foil hairline inside.
  ctx.lineWidth = 14;
  ctx.strokeStyle = palette.primary;
  roundRect(ctx, 18, 18, CARD_W - 36, CARD_H - 36, 30);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  roundRect(ctx, 34, 34, CARD_W - 68, CARD_H - 68, 20);
  ctx.stroke();
  for (const m of [mctx]) {
    m.lineWidth = 14;
    m.strokeStyle = '#fff';
    roundRect(m, 18, 18, CARD_W - 36, CARD_H - 36, 30);
    m.stroke();
    m.lineWidth = 3;
    roundRect(m, 34, 34, CARD_W - 68, CARD_H - 68, 20);
    m.stroke();
  }

  // Header: gem, title, tier
  drawGem(ctx, card.tier, PAD + 22, 96, 18);
  drawGem(mctx, card.tier, PAD + 22, 96, 18);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.font = `800 30px ${FONT_STACK}`;
  ctx.fillText(fitText(ctx, card.title, CARD_W - PAD * 2 - 220), PAD + 56, 96);
  ctx.textAlign = 'right';
  ctx.font = `700 18px ${FONT_STACK}`;
  ctx.fillStyle = tier.color;
  const finish = FINISH_LABEL[card.finish];
  ctx.fillText((finish ? `${finish} · ` : '') + tier.label.toUpperCase(), CARD_W - PAD, 96);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Company plate
  ctx.font = `600 20px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.fillText(fitText(ctx, `for ${input.companyName}`, CARD_W - PAD * 2), PAD, 150);

  // Watermark: the tier gem, large and faint, so the lower half of a short
  // card is a composed surface rather than empty ink.
  ctx.save();
  ctx.globalAlpha = 0.11;
  drawGem(ctx, card.tier, CARD_W - 170, CARD_H - 270, 170);
  ctx.restore();

  // Headline: bigger when the card has little else to say.
  const few = card.items.length <= 3;
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${few ? 50 : 44}px ${FONT_STACK}`;
  const lines = wrapText(ctx, card.headline || 'Printing…', CARD_W - PAD * 2, few ? 5 : 4);
  let y = 218;
  for (const line of lines) {
    ctx.fillText(line, PAD, y);
    mctx.fillStyle = '#fff';
    mctx.font = ctx.font;
    mctx.fillText(line, PAD, y);
    y += few ? 58 : 52;
  }

  // Items: up to four rows, the rest live in the details sheet.
  y += 18;
  ctx.strokeStyle = rgba(palette.primary, 0.6);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(CARD_W - PAD, y);
  ctx.stroke();
  y += 44;
  const shown = card.items.slice(0, 4);
  for (const item of shown) {
    // The meta gets at most a third of the row so the title stays readable.
    ctx.font = `500 20px ${MONO_STACK}`;
    const meta = item.meta ? fitText(ctx, item.meta, (CARD_W - PAD * 2) * 0.34) : '';
    const metaW = meta ? ctx.measureText(meta).width + 24 : 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 26px ${FONT_STACK}`;
    ctx.fillText(fitText(ctx, item.title, CARD_W - PAD * 2 - metaW), PAD, y);
    if (meta) {
      ctx.textAlign = 'right';
      ctx.font = `500 20px ${MONO_STACK}`;
      ctx.fillStyle = tier.color;
      ctx.fillText(meta, CARD_W - PAD, y);
      ctx.textAlign = 'left';
    }
    if (item.subtitle) {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = `500 21px ${FONT_STACK}`;
      const sub = wrapText(ctx, item.subtitle, CARD_W - PAD * 2, 2);
      for (const s of sub) {
        y += 30;
        ctx.fillText(s, PAD, y);
      }
    }
    y += 52;
    if (y > CARD_H - 190) break;
  }
  if (card.items.length > shown.length) {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = `600 20px ${FONT_STACK}`;
    ctx.fillText(`+${card.items.length - shown.length} more inside`, PAD, y);
  }

  // The note, when the model had advice, sits above the receipt, and only when
  // the items left it room; the details sheet always carries it.
  if (card.note) {
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = `500 22px ${FONT_STACK}`;
    const noteLines = wrapText(ctx, card.note, CARD_W - PAD * 2 - 140, 3);
    let ny = CARD_H - 120 - (noteLines.length - 1) * 30;
    if (y + 20 > ny - 30) noteLines.length = 0;
    for (const line of noteLines) {
      ctx.fillText(line, PAD, ny);
      ny += 30;
    }
  }

  // Receipt: the pitch, printed small. Real calls, real cost.
  const calls = card.sources.length;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = `500 20px ${MONO_STACK}`;
  ctx.fillText(`${calls} API call${calls === 1 ? '' : 's'} · $${card.costUsd.toFixed(3)}`, PAD, CARD_H - 74);
  drawWordmark(ctx, CARD_W - PAD, CARD_H - 82, 24, '#ffffff');
  drawWordmark(mctx, CARD_W - PAD, CARD_H - 82, 24, '#ffffff');

  return { color, mask };
}
