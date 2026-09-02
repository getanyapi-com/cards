import type { Finish, Tier } from '@shared/contract';

export interface TierStyle {
  label: string;
  color: string; // the gem and label color
  glow: string; // rgba glow behind the gem
}

export const TIER_STYLE: Record<Tier, TierStyle> = {
  common: { label: 'Common', color: '#d9d9de', glow: 'rgba(255,255,255,0.18)' },
  uncommon: { label: 'Uncommon', color: '#7db2ff', glow: 'rgba(125,178,255,0.35)' },
  rare: { label: 'Rare', color: '#c98bff', glow: 'rgba(201,139,255,0.45)' },
  ultra: { label: 'Ultra', color: '#f0cc6a', glow: 'rgba(240,204,106,0.55)' },
};

export const FINISH_LEVEL: Record<Finish, number> = { matte: 0, foil: 1, holo: 2, prism: 3 };

export const FINISH_LABEL: Record<Finish, string> = {
  matte: '',
  foil: 'Foil',
  holo: 'Holo',
  prism: 'Prism',
};

// Draw the tier gem centered at (x, y) with the given radius.
export function drawGem(ctx: CanvasRenderingContext2D, tier: Tier, x: number, y: number, r: number): void {
  const style = TIER_STYLE[tier];
  ctx.save();
  ctx.shadowColor = style.glow;
  ctx.shadowBlur = r * 1.6;
  ctx.fillStyle = style.color;
  ctx.beginPath();
  if (tier === 'common') {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  } else if (tier === 'uncommon') {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
  } else if (tier === 'rare') {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? r : r * 0.45;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
  } else {
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
  }
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  // A small highlight so the gem reads as a cut stone, not a flat icon.
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.3, y - r * 0.35, r * 0.28, r * 0.18, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
