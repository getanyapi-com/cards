import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { paintPackArt } from '../cardart/packArt';
import { createPackMesh, type PackMeshHandle } from './packMesh';
import { PACK_SIZE } from './geometry';

// The pack on the home page: the thing itself, turning slowly, in AnyAPI's own
// colors. It shows what a visitor gets before a word of copy is read.
function Pack({ art }: { art: HTMLCanvasElement }) {
  const { viewport } = useThree();
  const ref = useRef<THREE.Group>(null);
  const handle = useRef<PackMeshHandle | null>(null);
  const pointer = useRef(new THREE.Vector2());
  useEffect(() => {
    const h = createPackMesh(art);
    handle.current = h;
    ref.current?.add(h.group);
    return () => {
      ref.current?.remove(h.group);
      h.dispose();
    };
  }, [art]);
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.set((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
    };
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
  useFrame((state, delta) => {
    const g = ref.current;
    const h = handle.current;
    if (!g || !h) return;
    const t = state.clock.elapsedTime;
    const fit = Math.min(1, (viewport.height * 0.9) / PACK_SIZE.h, (viewport.width * 0.8) / PACK_SIZE.w);
    g.scale.setScalar(fit);
    g.rotation.y += ((Math.sin(t * 0.5) * 0.45 + pointer.current.x * 0.5) - g.rotation.y) * (1 - Math.exp(-delta * 4));
    g.rotation.x += ((Math.sin(t * 0.8) * 0.08 - pointer.current.y * 0.25) - g.rotation.x) * (1 - Math.exp(-delta * 4));
    g.position.y = Math.sin(t * 1.2) * 0.06;
    for (const m of h.materials) {
      m.uniforms.time.value = t;
      m.uniforms.tilt.value.set(Math.sin(t * 0.5) * 0.6 + pointer.current.x * 0.4, pointer.current.y * 0.4);
    }
  });
  return <group ref={ref} />;
}

export function HeroPack() {
  const [art, setArt] = useState<HTMLCanvasElement | null>(null);
  useEffect(() => {
    let cancelled = false;
    void paintPackArt({
      name: 'Your company',
      domain: 'yourcompany.com',
      date: new Date().toISOString().slice(0, 10),
      seed: 20260902,
      palette: { primary: '#1f4fe0', secondary: '#0e1c5c', ink: 'light' },
    }).then((c) => {
      if (!cancelled) setArt(c);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <Canvas dpr={[1, 2]} camera={{ fov: 32, position: [0, 0, 6.4] }} gl={{ antialias: true, alpha: true }} style={{ width: '100%', height: '100%' }}>
      <ambientLight intensity={1.1} />
      <directionalLight position={[2, 4, 5]} intensity={1.4} />
      {art && <Pack art={art} />}
    </Canvas>
  );
}
