import UPNG from 'upng-js';
import { describe, expect, it } from 'vitest';
import { MONO_PALETTE, buildPalette, faviconUrl, hashPalette, isPngUrl, paletteFromRgba } from './palette';

// A tiny generated PNG is enough: the palette only ever counts pixels.
function png(pixels: Array<[number, number, number, number]>, width: number): Uint8Array {
  const rgba = new Uint8Array(pixels.length * 4);
  pixels.forEach(([r, g, b, a], i) => rgba.set([r, g, b, a], i * 4));
  const buf = UPNG.encode([rgba.buffer as ArrayBuffer], width, pixels.length / width, 0);
  return new Uint8Array(buf);
}

function fill(count: number, color: [number, number, number, number]) {
  return Array.from({ length: count }, () => color);
}

function fakeFetch(bodies: Record<string, Uint8Array>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    const body = bodies[url];
    if (!body) return new Response('no', { status: 404 });
    return new Response(body as unknown as BodyInit, { status: 200 });
  }) as typeof fetch;
}

const ORANGE: [number, number, number, number] = [230, 80, 20, 255];
const TEAL: [number, number, number, number] = [20, 160, 170, 255];
const WHITE: [number, number, number, number] = [255, 255, 255, 255];

describe('paletteFromRgba', () => {
  it('picks the most frequent saturated color', () => {
    const rgba = new Uint8Array([...ORANGE, ...ORANGE, ...ORANGE, ...WHITE]);
    const palette = paletteFromRgba(rgba);
    expect(palette?.primary).toBe('#e65014');
  });

  it('reads light ink on a dark brand color', () => {
    expect(paletteFromRgba(new Uint8Array([...ORANGE]))?.ink).toBe('light');
    expect(paletteFromRgba(new Uint8Array([250, 230, 40, 255]))?.ink).toBe('dark');
  });

  it('takes a second hue far enough from the first', () => {
    const rgba = new Uint8Array([...ORANGE, ...ORANGE, ...TEAL]);
    expect(paletteFromRgba(rgba)?.secondary).toBe('#14a0aa');
  });

  it('derives a secondary when the logo has one hue', () => {
    const palette = paletteFromRgba(new Uint8Array([...ORANGE, ...ORANGE]));
    expect(palette?.secondary).not.toBe(palette?.primary);
    expect(palette?.secondary).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('ignores paper, ink and grey', () => {
    const rgba = new Uint8Array([...WHITE, 0, 0, 0, 255, 128, 130, 132, 255, 250, 250, 250, 255]);
    expect(paletteFromRgba(rgba)).toBeNull();
  });

  it('ignores transparent pixels', () => {
    expect(paletteFromRgba(new Uint8Array([230, 80, 20, 0]))).toBeNull();
  });
});

describe('buildPalette', () => {
  it('reads the favicon when there is no logo', async () => {
    const url = faviconUrl('stripe.com');
    const palette = await buildPalette('stripe.com', [], fakeFetch({ [url]: png(fill(16, ORANGE), 4) }));
    expect(palette.primary).toBe('#e65014');
    expect(palette.logoUrl).toBe(url);
  });

  it('prefers a PNG logo the profile found', async () => {
    const logo = 'https://stripe.com/logo.png';
    const palette = await buildPalette(
      'stripe.com',
      ['https://stripe.com/logo.svg', logo],
      fakeFetch({ [logo]: png(fill(16, TEAL), 4), [faviconUrl('stripe.com')]: png(fill(16, ORANGE), 4) }),
    );
    expect(palette.primary).toBe('#14a0aa');
    expect(palette.logoUrl).toBe(logo);
  });

  it('falls back to the domain hash when nothing decodes', async () => {
    const palette = await buildPalette('stripe.com', [], fakeFetch({}));
    expect(palette).toEqual(hashPalette('stripe.com'));
    expect(palette.logoUrl).toBeUndefined();
  });

  it('prints a black-and-white brand in ink and keeps its logo', async () => {
    const palette = await buildPalette(
      'stripe.com',
      [],
      fakeFetch({ [faviconUrl('stripe.com')]: png(fill(16, WHITE), 4) }),
    );
    expect(palette.primary).toBe(MONO_PALETTE.primary);
    expect(palette.logoUrl).toBe(faviconUrl('stripe.com'));
  });
});

describe('hashPalette', () => {
  it('gives one domain the same color every day', () => {
    expect(hashPalette('stripe.com')).toEqual(hashPalette('stripe.com'));
    expect(hashPalette('stripe.com').primary).not.toBe(hashPalette('vercel.com').primary);
    expect(hashPalette('stripe.com').primary).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('isPngUrl', () => {
  it('takes PNG only', () => {
    expect(isPngUrl('https://x.com/a.png')).toBe(true);
    expect(isPngUrl('https://x.com/a.PNG?v=2')).toBe(true);
    expect(isPngUrl('https://x.com/a.svg')).toBe(false);
    expect(isPngUrl('https://x.com/favicon.ico')).toBe(false);
    expect(isPngUrl('https://x.com/a.webp')).toBe(false);
  });
});
