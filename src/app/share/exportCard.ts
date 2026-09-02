import * as THREE from 'three';
import type { Card, Palette } from '@shared/contract';
import { createCardMesh } from '../scene/cardMesh';
import { FINISH_LEVEL } from '../cardart/tierStyle';
import { drawWordmark } from '../cardart/mark';
import { mix } from '../cardart/color';
import { FONT_STACK, MONO_STACK } from '../cardart/text';

const OUT_W = 1080;
const OUT_H = 1350;

// Renders one card at a hero angle, foil lit, on a ground in the company's
// colors, with the domain and where to open your own. This is the image people
// post, so it is composed for the X feed (4:5) and never depends on the live
// canvas size.
export async function renderShareImage(opts: {
  card: Card;
  palette: Palette;
  domain: string;
  face: { color: HTMLCanvasElement; mask: HTMLCanvasElement };
  back: HTMLCanvasElement;
}): Promise<Blob> {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(OUT_W, OUT_H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, OUT_W / OUT_H, 0.1, 50);
  camera.position.set(0, 0, 8.6);
  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(2, 4, 5);
  scene.add(key);

  const handle = createCardMesh({ back: opts.back, face: opts.face, finish: FINISH_LEVEL[opts.card.finish] });
  handle.group.rotation.set(0.08, -0.32, 0.03);
  handle.group.position.set(0, 0.3, 0);
  for (const m of [handle.front, handle.back]) {
    m.uniforms.tilt.value.set(0.42, 0.18);
    m.uniforms.time.value = 3.2;
    m.uniforms.flash.value = opts.card.tier === 'common' ? 0 : 0.15;
  }
  scene.add(handle.group);
  renderer.render(scene, camera);

  const out = document.createElement('canvas');
  out.width = OUT_W;
  out.height = OUT_H;
  const ctx = out.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, OUT_W, OUT_H);
  g.addColorStop(0, mix(opts.palette.secondary, '#000000', 0.55));
  g.addColorStop(1, '#08080a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, OUT_W, OUT_H);
  const glow = ctx.createRadialGradient(OUT_W / 2, OUT_H * 0.45, 50, OUT_W / 2, OUT_H * 0.45, OUT_W * 0.7);
  glow.addColorStop(0, mix(opts.palette.primary, '#000000', 0.2));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, OUT_W, OUT_H);
  ctx.globalAlpha = 1;
  ctx.drawImage(renderer.domElement, 0, 0);

  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = `800 40px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.fillText(opts.domain, 64, OUT_H - 96);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = `500 24px ${MONO_STACK}`;
  ctx.fillText('open yours at getanyapi.com/cards', 64, OUT_H - 56);
  drawWordmark(ctx, OUT_W - 64, OUT_H - 80, 34, '#ffffff');

  handle.dispose();
  renderer.dispose();
  return new Promise((resolve, reject) => {
    out.toBlob((b) => (b ? resolve(b) : reject(new Error('export failed'))), 'image/png');
  });
}

export async function shareOrDownload(blob: Blob, filename: string, text: string): Promise<void> {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], text });
      return;
    } catch {
      // Cancelled or unsupported; fall through to a download.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
