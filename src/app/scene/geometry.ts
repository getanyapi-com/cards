import * as THREE from 'three';

export const CARD_SIZE = { w: 2.5, h: 3.5, r: 0.14, depth: 0.014 };
export const PACK_SIZE = { w: 2.6, h: 3.76, strip: 0.3 };

function roundedShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// ShapeGeometry leaves UVs in shape units; remap so the art fills the card.
function remapUv(geometry: THREE.BufferGeometry, w: number, h: number): void {
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  }
  uv.needsUpdate = true;
}

export function cardFaceGeometry(): THREE.BufferGeometry {
  const g = new THREE.ShapeGeometry(roundedShape(CARD_SIZE.w, CARD_SIZE.h, CARD_SIZE.r), 12);
  remapUv(g, CARD_SIZE.w, CARD_SIZE.h);
  return g;
}

export function cardEdgeGeometry(): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(roundedShape(CARD_SIZE.w, CARD_SIZE.h, CARD_SIZE.r), {
    depth: CARD_SIZE.depth,
    bevelEnabled: false,
    curveSegments: 12,
  });
  g.translate(0, 0, -CARD_SIZE.depth / 2);
  return g;
}

// The pouch body and its tear strip share one texture: the strip's UVs cover
// the top slice so the art is continuous until the moment it tears.
export function packBodyGeometry(): THREE.BufferGeometry {
  const h = PACK_SIZE.h - PACK_SIZE.strip;
  const g = new THREE.PlaneGeometry(PACK_SIZE.w, h, 36, 64);
  g.translate(0, -PACK_SIZE.strip / 2, 0);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const cut = h / PACK_SIZE.h;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * cut);
  uv.needsUpdate = true;
  return g;
}

export function packStripGeometry(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(PACK_SIZE.w, PACK_SIZE.strip, 36, 6);
  g.translate(0, (PACK_SIZE.h - PACK_SIZE.strip) / 2, 0);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const cut = (PACK_SIZE.h - PACK_SIZE.strip) / PACK_SIZE.h;
  for (let i = 0; i < uv.count; i++) uv.setY(i, cut + uv.getY(i) * (1 - cut));
  uv.needsUpdate = true;
  return g;
}
