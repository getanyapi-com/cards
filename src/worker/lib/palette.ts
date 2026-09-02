import UPNG from 'upng-js';
import type { Palette } from '@shared/contract';

// A pack is printed in the company's own colors. We buy nothing for this: the
// favicon (or a logo the profile step found) is a public image, and the colors
// come out of its pixels. When there is no readable image the domain name
// itself picks a stable hue, so the same domain always prints the same.

const SECONDARY_MIN_HUE_DISTANCE = 40;
const DERIVED_HUE_ROTATION = 30;
const DERIVED_DARKEN = 0.15;

export async function buildPalette(
  domain: string,
  logoCandidates: readonly string[] = [],
  fetchImpl: typeof fetch = fetch,
): Promise<Palette> {
  const urls = [...logoCandidates.filter(isPngUrl), faviconUrl(domain)];
  for (const url of urls) {
    const rgba = await loadRgba(url, fetchImpl);
    if (!rgba) continue;
    const picked = paletteFromRgba(rgba);
    if (picked) return { ...picked, logoUrl: url };
    // A readable logo with no saturated color is a black-and-white brand
    // (Vercel, Apple); print it in ink rather than a random hue.
    return { ...MONO_PALETTE, logoUrl: url };
  }
  return hashPalette(domain);
}

export const MONO_PALETTE: Omit<Palette, 'logoUrl'> = { primary: '#161616', secondary: '#2e2e2e', ink: 'light' };

export function faviconUrl(domain: string): string {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
}

// SVG, ICO and WebP are not worth a decoder here; the favicon endpoint always
// answers with a PNG, so one decoder covers every path.
export function isPngUrl(url: string): boolean {
  const path = url.split(/[?#]/)[0] ?? '';
  return path.toLowerCase().endsWith('.png');
}

async function loadRgba(url: string, fetchImpl: typeof fetch): Promise<Uint8Array | null> {
  try {
    const res = await fetchImpl(url);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!isPngBytes(bytes)) return null;
    return decodeRgba(bytes);
  } catch {
    return null;
  }
}

function isPngBytes(bytes: Uint8Array): boolean {
  return bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

function decodeRgba(bytes: Uint8Array): Uint8Array | null {
  try {
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const img = UPNG.decode(buf);
    const frame = UPNG.toRGBA8(img)[0];
    return frame ? new Uint8Array(frame) : null;
  } catch {
    return null;
  }
}

interface Bin {
  count: number;
  r: number;
  g: number;
  b: number;
}

// Quantize to 16 levels per channel so near-identical pixels count as one
// color, then throw away the paper and the ink: white, black and grey say
// nothing about a brand.
export function paletteFromRgba(rgba: Uint8Array): Omit<Palette, 'logoUrl'> | null {
  const bins = new Map<number, Bin>();
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if ((rgba[i + 3] ?? 0) < 128) continue;
    const r = rgba[i] ?? 0;
    const g = rgba[i + 1] ?? 0;
    const b = rgba[i + 2] ?? 0;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (min > 240 || max < 24 || max - min < 32) continue;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bin = bins.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bin.count += 1;
    bin.r += r;
    bin.g += g;
    bin.b += b;
    bins.set(key, bin);
  }
  const ranked = [...bins.values()].sort((a, b) => b.count - a.count).map(binColor);
  const primary = ranked[0];
  if (!primary) return null;
  const primaryHue = rgbToHsl(primary)[0];
  const secondary = ranked
    .slice(1)
    .find((c) => hueDistance(rgbToHsl(c)[0], primaryHue) > SECONDARY_MIN_HUE_DISTANCE);
  const primaryHex = toHex(primary);
  return {
    primary: primaryHex,
    secondary: secondary ? toHex(secondary) : deriveSecondary(primaryHex),
    ink: relativeLuminance(primary) < 0.5 ? 'light' : 'dark',
  };
}

function binColor(bin: Bin): [number, number, number] {
  return [Math.round(bin.r / bin.count), Math.round(bin.g / bin.count), Math.round(bin.b / bin.count)];
}

// No logo, no favicon: the name still has to print in a color, and the same
// name has to print in the same color every day.
export function hashPalette(domain: string): Palette {
  const hue = fnv1a(domain) % 360;
  const primary = toHex(hslToRgb(hue, 0.7, 0.45));
  return { primary, secondary: deriveSecondary(primary), ink: 'light' };
}

function deriveSecondary(primaryHex: string): string {
  const [h, s, l] = rgbToHsl(fromHex(primaryHex));
  return toHex(hslToRgb((h + DERIVED_HUE_ROTATION) % 360, s, Math.max(0, l * (1 - DERIVED_DARKEN))));
}

function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function rgbToHsl([r, g, b]: [number, number, number]): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return [0, 0, l];
  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let h: number;
  if (max === rn) h = ((gn - bn) / delta) % 6;
  else if (max === gn) h = (bn - rn) / delta + 2;
  else h = (rn - gn) / delta + 4;
  h = h * 60;
  return [h < 0 ? h + 360 : h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = ((h % 360) + 360) % 360 / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const m = l - c / 2;
  const parts: Array<[number, number, number]> = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ];
  const [r, g, b] = parts[Math.floor(hp) % 6] ?? [0, 0, 0];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((c) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, '0')).join('')}`;
}

function fromHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    Number.parseInt(h.slice(0, 2), 16) || 0,
    Number.parseInt(h.slice(2, 4), 16) || 0,
    Number.parseInt(h.slice(4, 6), 16) || 0,
  ];
}
