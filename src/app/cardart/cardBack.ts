import type { Palette } from '@shared/contract';
import { mix } from './color';
import { drawMark } from './mark';
import { drawPattern } from './pattern';
import { FONT_STACK, MONO_STACK, ensureFonts, roundRect } from './text';
import { CARD_H, CARD_W } from './cardFace';

// The back of every card in a pack: company colors, the AnyAPI mark in a crest,
// the domain. Shared by all five so the stack reads as one set.
export async function paintCardBack(palette: Palette, domain: string, seed: number): Promise<HTMLCanvasElement> {
  await ensureFonts();
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d')!;
  const ink = palette.ink === 'light' ? '#ffffff' : '#0a0a0a';

  const g = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  g.addColorStop(0, palette.secondary);
  g.addColorStop(1, mix(palette.primary, '#000000', 0.35));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  drawPattern(ctx, CARD_W, CARD_H, seed ^ 0x9e3779b9, ink);

  // Border and inner frame
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 6;
  roundRect(ctx, 22, 22, CARD_W - 44, CARD_H - 44, 28);
  ctx.stroke();
  ctx.lineWidth = 2;
  roundRect(ctx, 40, 40, CARD_W - 80, CARD_H - 80, 18);
  ctx.stroke();

  // Crest with the tag mark
  const cx = CARD_W / 2;
  const cy = CARD_H / 2 - 20;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(cx, cy, 120, 0, Math.PI * 2);
  ctx.fill();
  drawMark(ctx, cx - 70, cy - 70, 140);

  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.font = `800 34px ${FONT_STACK}`;
  ctx.fillText('anyapi cards', cx, cy + 190);
  ctx.font = `500 22px ${MONO_STACK}`;
  ctx.globalAlpha = 0.75;
  ctx.fillText(domain, cx, cy + 228);
  ctx.globalAlpha = 1;
  return canvas;
}
