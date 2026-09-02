import * as THREE from 'three';
import { cardEdgeGeometry, cardFaceGeometry } from './geometry';
import { canvasTexture, createFoilMaterial, type FoilUniforms } from './foilMaterial';

export interface CardMeshHandle {
  group: THREE.Group;
  front: THREE.ShaderMaterial & { uniforms: FoilUniforms };
  back: THREE.ShaderMaterial & { uniforms: FoilUniforms };
  setFace(color: HTMLCanvasElement, mask: HTMLCanvasElement): void;
  dispose(): void;
}

// A card is a front face, a back face, and a thin dark edge between them, so it
// has weight when it flips. The face art can be swapped once the card prints.
export function createCardMesh(opts: {
  back: HTMLCanvasElement;
  face?: { color: HTMLCanvasElement; mask: HTMLCanvasElement };
  finish: number;
}): CardMeshHandle {
  const group = new THREE.Group();
  const faceGeo = cardFaceGeometry();
  const backTex = canvasTexture(opts.back);
  const blank = document.createElement('canvas');
  blank.width = blank.height = 4;
  const blankCtx = blank.getContext('2d')!;
  blankCtx.fillStyle = '#101014';
  blankCtx.fillRect(0, 0, 4, 4);

  const front = createFoilMaterial({
    map: opts.face ? canvasTexture(opts.face.color) : canvasTexture(blank),
    mask: opts.face ? canvasTexture(opts.face.mask) : undefined,
    finish: opts.finish,
  });
  const back = createFoilMaterial({ map: backTex, finish: Math.min(opts.finish, 1) });

  const frontMesh = new THREE.Mesh(faceGeo, front);
  frontMesh.position.z = 0.0075;
  const backMesh = new THREE.Mesh(faceGeo, back);
  backMesh.position.z = -0.0075;
  backMesh.rotation.y = Math.PI;
  const edge = new THREE.Mesh(cardEdgeGeometry(), new THREE.MeshStandardMaterial({ color: '#1a1a20', roughness: 0.6 }));
  group.add(edge, frontMesh, backMesh);

  return {
    group,
    front,
    back,
    setFace(color, mask) {
      front.uniforms.map.value?.dispose();
      front.uniforms.maskMap.value?.dispose();
      front.uniforms.map.value = canvasTexture(color);
      front.uniforms.maskMap.value = canvasTexture(mask);
      front.uniforms.hasMask.value = 1;
    },
    dispose() {
      faceGeo.dispose();
      edge.geometry.dispose();
      (edge.material as THREE.Material).dispose();
      for (const m of [front, back]) {
        m.uniforms.map.value?.dispose();
        m.uniforms.maskMap.value?.dispose();
        m.dispose();
      }
    },
  };
}
