import type { Palette } from '@shared/contract';
import { mix, rgba } from './color';
import { drawWordmark } from './mark';
import { drawPattern } from './pattern';
import { FONT_STACK, MONO_STACK, ensureFonts, fitText, roundRect } from './text';

export const PACK_W = 720;
export const PACK_H = 1040;

export interface PackArtInput {
  name: string;
  domain: string;
  date: string;
  seed: number;
  palette: Palette;
  logo?: HTMLImageElement | null;
}

// Paints the front of a booster pack: the company's colors, its logo in a
// crest, the pack date, and a small AnyAPI mark bottom-right. The canvas is
// used as a texture by the 3D pack and drawn directly for home-grid tiles.
export async function paintPackArt(input: PackArtInput, canvas = document.createElement('canvas')): Promise<HTMLCanvasElement> {
  await ensureFonts();
  const { palette, seed } = input;
  canvas.width = PACK_W;
  canvas.height = PACK_H;
  const ctx = canvas.getContext('2d')!;
  const ink = palette.ink === 'light' ? '#ffffff' : '#0a0a0a';
  const inkSoft = palette.ink === 'light' ? 'rgba(255,255,255,0.72)' : 'rgba(0,0,0,0.6)';

  // Base: a diagonal blend from primary to secondary, darkened toward the foot
  // so the pack has weight at the bottom like a real foil pouch.
  const g = ctx.createLinearGradient(0, 0, PACK_W, PACK_H);
  g.addColorStop(0, palette.primary);
  g.addColorStop(0.55, palette.secondary);
  g.addColorStop(1, mix(palette.secondary, '#000000', 0.45));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, PACK_W, PACK_H);
  drawPattern(ctx, PACK_W, PACK_H, seed, ink);

  // Crimp bands top and bottom: the sealed edges of the pouch.
  const band = ctx.createLinearGradient(0, 0, 0, 70);
  band.addColorStop(0, 'rgba(255,255,255,0.28)');
  band.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, PACK_W, 70);
  ctx.save();
  ctx.translate(0, PACK_H);
  ctx.scale(1, -1);
  ctx.fillRect(0, 0, PACK_W, 70);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (const y of [58, PACK_H - 58]) {
    ctx.beginPath();
    for (let x = 0; x <= PACK_W; x += 12) ctx.lineTo(x, y + (x / 12) % 2 === 0 ? y : y + 5);
    ctx.stroke();
  }
  // Tear notch, top right.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.moveTo(PACK_W - 46, 0);
  ctx.lineTo(PACK_W - 34, 22);
  ctx.lineTo(PACK_W - 22, 0);
  ctx.fill();

  // Crest: a pale disc holding the logo, ringed in ink.
  const cx = PACK_W / 2;
  const cy = PACK_H * 0.42;
  const R = 150;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 20;
  ctx.fillStyle = palette.ink === 'light' ? 'rgba(255,255,255,0.94)' : 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = rgba(palette.primary, 0.9);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, R - 12, 0, Math.PI * 2);
  ctx.stroke();
  if (input.logo) {
    const s = Math.min((R * 1.1) / input.logo.width, (R * 1.1) / input.logo.height);
    const w = input.logo.width * s;
    const h = input.logo.height * s;
    ctx.drawImage(input.logo, cx - w / 2, cy - h / 2, w, h);
  } else {
    ctx.fillStyle = palette.primary;
    ctx.font = `800 120px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(input.name.slice(0, 1).toUpperCase(), cx, cy + 8);
  }

  // Name plate under the crest.
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 58px ${FONT_STACK}`;
  ctx.fillText(fitText(ctx, input.name, PACK_W - 120), cx, cy + R + 96);
  ctx.fillStyle = inkSoft;
  ctx.font = `500 24px ${MONO_STACK}`;
  ctx.fillText(input.domain, cx, cy + R + 138);

  // Series line and date at the top.
  ctx.font = `700 22px ${FONT_STACK}`;
  ctx.fillStyle = inkSoft;
  ctx.textAlign = 'left';
  ctx.fillText('BOOSTER PACK', 56, 128);
  ctx.textAlign = 'right';
  ctx.font = `500 22px ${MONO_STACK}`;
  ctx.fillText(input.date, PACK_W - 56, 128);
  ctx.textAlign = 'left';
  ctx.font = `600 20px ${FONT_STACK}`;
  ctx.fillText('5 CARDS  ·  REAL DATA', 56, PACK_H - 112);

  // Pill: "insights inside".
  ctx.save();
  roundRect(ctx, 56, 150, 236, 40, 20);
  ctx.fillStyle = palette.ink === 'light' ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.12)';
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.font = `700 18px ${FONT_STACK}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('5 INSIGHTS INSIDE', 76, 171);
  ctx.restore();

  drawWordmark(ctx, PACK_W - 56, PACK_H - 112, 26, ink);
  return canvas;
}
