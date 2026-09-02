import * as THREE from 'three';
import { packBodyGeometry, packStripGeometry } from './geometry';
import { canvasTexture, createFoilMaterial, type FoilUniforms } from './foilMaterial';

export interface PackMeshHandle {
  group: THREE.Group;
  body: THREE.Group;
  strip: THREE.Group;
  materials: Array<THREE.ShaderMaterial & { uniforms: FoilUniforms }>;
  dispose(): void;
}

// The booster: an inflated pouch with the same art on both sides and a tear
// strip across the top that leaves as one piece.
export function createPackMesh(art: HTMLCanvasElement): PackMeshHandle {
  const group = new THREE.Group();
  const body = new THREE.Group();
  const strip = new THREE.Group();
  const tex = canvasTexture(art);
  const materials: PackMeshHandle['materials'] = [];

  const make = (geo: THREE.BufferGeometry, puff: number, parent: THREE.Group, back: boolean) => {
    const m = createFoilMaterial({ map: tex, finish: 1.15, puff });
    materials.push(m);
    const mesh = new THREE.Mesh(geo, m);
    if (back) mesh.rotation.y = Math.PI;
    parent.add(mesh);
  };
  make(packBodyGeometry(), 0.22, body, false);
  make(packBodyGeometry(), 0.22, body, true);
  make(packStripGeometry(), 0.06, strip, false);
  make(packStripGeometry(), 0.06, strip, true);
  group.add(body, strip);

  return {
    group,
    body,
    strip,
    materials,
    dispose() {
      tex.dispose();
      for (const m of materials) m.dispose();
      group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    },
  };
}
