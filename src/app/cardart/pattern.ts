import { rng } from './rng';

// The pack and card-back pattern. Seeded, so the same pack always prints the
// same, and two packs of the same company on different days look like siblings
// rather than copies: the ray angle, lattice pitch, and crest drift with the seed.
export function drawPattern(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: number,
  ink: string,
): void {
  const r = rng(seed);
  const angle = -0.9 + r() * 1.8;
  const pitch = 22 + Math.floor(r() * 18);
  const crestX = w * (0.3 + r() * 0.4);
  const crestY = h * (0.3 + r() * 0.25);
  const rays = 10 + Math.floor(r() * 10);

  ctx.save();
  // Dot lattice
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.14;
  for (let y = pitch / 2; y < h; y += pitch) {
    for (let x = pitch / 2; x < w; x += pitch) {
      ctx.beginPath();
      ctx.arc(x, y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Rays from the crest
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1;
  for (let i = 0; i < rays; i++) {
    const a = angle + (i / rays) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(crestX, crestY);
    ctx.lineTo(crestX + Math.cos(a) * w * 1.5, crestY + Math.sin(a) * w * 1.5);
    ctx.stroke();
  }
  // Crest rings
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.arc(crestX, crestY, w * 0.11 * i, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
