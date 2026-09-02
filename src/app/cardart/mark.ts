import { FONT_STACK } from './text';

// The AnyAPI tag mark from brand/anyapi-mark.svg, drawn into a box of `size`
// at (x, y). Marketing surfaces always use the light-mode brand blue.
const TAG_PATH =
  'M26 6h12a4 4 0 0 1 4 4v12L27.7 36.3a2.4 2.4 0 0 1-3.4 0L11.7 23.7a2.4 2.4 0 0 1 .1-3.5Z';
export const BRAND_BLUE = '#1f4fe0';

export function drawMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, fill = BRAND_BLUE): void {
  const s = size / 36;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.translate(-8.3, -4);
  ctx.fillStyle = fill;
  ctx.fill(new Path2D(TAG_PATH));
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(34, 13.5, 2.9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2.9;
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(24.5, 23);
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(0, 6);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

// Small "anyapi" wordmark with the mark, bottom-right style. Returns its width.
export function drawWordmark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  color: string,
  align: 'left' | 'right' = 'right',
): number {
  ctx.save();
  ctx.font = `800 ${height}px ${FONT_STACK}`;
  ctx.textBaseline = 'middle';
  const text = 'anyapi';
  const textW = ctx.measureText(text).width - height * 0.04;
  const gap = height * 0.35;
  const total = height + gap + textW;
  const startX = align === 'right' ? x - total : x;
  drawMark(ctx, startX, y - height / 2, height);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.fillText(text, startX + height + gap, y + height * 0.04);
  ctx.restore();
  return total;
}
