import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Card } from '@shared/contract';
import type { Tilt } from './useTilt';
import { createCardMesh, type CardMeshHandle } from './cardMesh';
import { createPackMesh, type PackMeshHandle } from './packMesh';
import { CARD_SIZE, PACK_SIZE } from './geometry';
import { FINISH_LEVEL } from '../cardart/tierStyle';

export type Phase = 'sealed' | 'tearing' | 'opening' | 'reveal';

export interface CardArt {
  color: HTMLCanvasElement;
  mask: HTMLCanvasElement;
}

export interface SceneProps {
  phase: Phase;
  cards: Card[]; // 5 slots, in order; may be printing
  cardArt: Map<string, CardArt>; // card id -> painted face, once done
  backArt: HTMLCanvasElement | null;
  packArt: HTMLCanvasElement | null;
  activeIndex: number; // which card is face up in the center
  revealed: Set<string>; // ids the visitor has flipped
  tilt: React.MutableRefObject<Tilt>;
  onPhaseDone: (phase: Phase) => void;
  onFlipLanded: (card: Card) => void;
}

const FLIP_SECONDS = { common: 0.5, uncommon: 0.6, rare: 1.1, ultra: 1.7 } as const;

function easeOutBack(t: number): number {
  const c1 = 1.2;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function Stage(props: SceneProps) {
  const { viewport } = useThree();
  const root = useRef<THREE.Group>(null);
  const pack = useRef<PackMeshHandle | null>(null);
  const cardHandles = useRef<Map<string, CardMeshHandle>>(new Map());
  const flips = useRef<Map<string, { start: number; seconds: number; landed: boolean }>>(new Map());
  const phaseStart = useRef<number>(0);
  const lastPhase = useRef<Phase | null>(null);
  const tilt = useRef(new THREE.Vector2());
  const burst = useRef<THREE.Mesh>(null);
  const clock = useRef(0);

  // Fit the card to the viewport: phones are narrow, so scale the whole stage.
  const fit = Math.min(1, (viewport.width * 0.82) / CARD_SIZE.w, (viewport.height * 0.62) / CARD_SIZE.h);

  useEffect(() => {
    if (!props.packArt || !root.current) return;
    pack.current?.dispose();
    if (pack.current) root.current.remove(pack.current.group);
    const handle = createPackMesh(props.packArt);
    root.current.add(handle.group);
    pack.current = handle;
    return () => {
      handle.dispose();
    };
  }, [props.packArt]);

  useEffect(() => {
    if (!props.backArt || !root.current) return;
    for (const card of props.cards) {
      if (cardHandles.current.has(card.id)) continue;
      const handle = createCardMesh({ back: props.backArt, finish: FINISH_LEVEL[card.finish] });
      handle.group.visible = false;
      handle.group.position.set(0, -1.6, -0.35);
      handle.group.rotation.y = Math.PI;
      root.current.add(handle.group);
      cardHandles.current.set(card.id, handle);
    }
  }, [props.cards, props.backArt]);

  useEffect(() => {
    for (const [id, art] of props.cardArt) {
      const handle = cardHandles.current.get(id);
      if (handle && handle.front.uniforms.hasMask.value === 0) handle.setFace(art.color, art.mask);
    }
  }, [props.cardArt]);

  useEffect(() => {
    const handles = cardHandles.current;
    return () => {
      for (const h of handles.values()) h.dispose();
      handles.clear();
    };
  }, []);

  const shadow = useRef<THREE.Mesh>(null);
  const shadowMaterial = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(128, 64, 0, 128, 64, 120);
    grad.addColorStop(0, 'rgba(0,0,0,0.75)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 128);
    return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
  }, []);

  const burstMaterial = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.3, 'rgba(255,240,200,0.6)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    return new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
  }, []);

  useFrame((_, delta) => {
    clock.current += delta;
    const t = clock.current;
    if (props.phase !== lastPhase.current) {
      lastPhase.current = props.phase;
      phaseStart.current = t;
    }
    const since = t - phaseStart.current;
    tilt.current.lerp(new THREE.Vector2(props.tilt.current.x, props.tilt.current.y), 1 - Math.exp(-delta * 7));
    if (root.current) root.current.scale.setScalar(fit);
    if (shadow.current) {
      const lifted = props.phase === 'reveal' ? 0.15 : 0;
      shadow.current.position.y = -2.35 + lifted;
      shadowMaterial.opacity = props.phase === 'opening' ? 0.5 : 0.9;
    }

    // Pack
    const p = pack.current;
    if (p) {
      for (const m of p.materials) {
        m.uniforms.time.value = t;
        m.uniforms.tilt.value.copy(tilt.current);
      }
      p.group.visible = props.phase !== 'reveal';
      if (props.phase === 'sealed') {
        p.group.rotation.y = Math.sin(t * 0.6) * 0.18 + tilt.current.x * 0.35;
        p.group.rotation.x = -tilt.current.y * 0.25 + Math.sin(t * 0.9) * 0.04;
        p.group.position.y = Math.sin(t * 1.3) * 0.05;
        p.strip.position.set(0, 0, 0);
        p.strip.rotation.set(0, 0, 0);
        for (const m of p.materials) m.uniforms.opacity.value = 1;
      } else if (props.phase === 'tearing') {
        const k = Math.min(since / 0.55, 1);
        const e = easeInOut(k);
        p.group.rotation.x = Math.sin(since * 40) * 0.02 * (1 - k);
        p.strip.position.set(e * 1.6, e * 1.1, e * 0.8);
        p.strip.rotation.set(-e * 1.2, e * 0.6, e * 1.8);
        for (const m of p.materials.slice(2)) m.uniforms.opacity.value = 1 - Math.pow(k, 2);
        if (burst.current) {
          const b = burst.current;
          b.position.set(0, PACK_SIZE.h / 2 - 0.1, 0.3);
          b.scale.setScalar(1 + k * 6);
          burstMaterial.opacity = (1 - k) * 0.9;
        }
        if (k >= 1) props.onPhaseDone('tearing');
      } else if (props.phase === 'opening') {
        const k = Math.min(since / 0.7, 1);
        const e = easeInOut(Math.min(k / 0.6, 1));
        p.body.position.y = -e * 5;
        p.body.rotation.x = e * 0.6;
        for (const m of p.materials.slice(0, 2)) m.uniforms.opacity.value = 1 - Math.pow(Math.min(k / 0.6, 1), 2);
        burstMaterial.opacity = 0;
        if (k >= 1) props.onPhaseDone('opening');
      }
    }

    // Cards
    props.cards.forEach((card, index) => {
      const h = cardHandles.current.get(card.id);
      if (!h) return;
      const g = h.group;
      for (const m of [h.front, h.back]) {
        m.uniforms.time.value = t;
        m.uniforms.tilt.value.copy(tilt.current);
      }
      const inPack = props.phase === 'sealed' || props.phase === 'tearing';
      g.visible = !inPack;
      if (inPack) return;
      const isActive = index === props.activeIndex && props.phase === 'reveal';
      const isRevealed = props.revealed.has(card.id);
      const stackDepth = index - props.activeIndex;
      let target: THREE.Vector3;
      let rotY = Math.PI;
      let rotX = 0;
      let rotZ = 0;
      let scale = 1;

      if (props.phase === 'opening') {
        // The pouch drops away first; the stack rises out of where it was.
        const k = Math.min(since / 0.7, 1);
        const e = easeOutBack(Math.max(0, (k - 0.25) / 0.75));
        g.visible = k > 0.2;
        target = new THREE.Vector3(0, -0.9 + e * 1.05, -0.35 + e * 0.3 + index * 0.02);
        rotZ = (index - 2) * 0.02;
      } else if (isActive) {
        const flip = flips.current.get(card.id);
        let prog = 1;
        if (!isRevealed) {
          prog = 0;
        } else if (flip) {
          prog = Math.min((t - flip.start) / flip.seconds, 1);
          if (prog >= 1 && !flip.landed) {
            flip.landed = true;
            props.onFlipLanded(card);
          }
        }
        const e = card.tier === 'rare' || card.tier === 'ultra' ? easeInOut(prog) : easeOutBack(prog);
        rotY = Math.PI * (1 - e) + tilt.current.x * 0.45;
        rotX = -tilt.current.y * 0.35;
        const lift = Math.sin(prog * Math.PI) * 0.45;
        target = new THREE.Vector3(0, 0.15 + lift * 0.4, 0.4 + lift);
        scale = 1 + Math.sin(prog * Math.PI) * 0.06;
        h.front.uniforms.flash.value = card.tier === 'common' ? 0 : Math.sin(prog * Math.PI) * (card.tier === 'ultra' ? 1.2 : 0.7);
      } else if (isRevealed) {
        // Already seen: parked out of frame below, ready to be recalled.
        target = new THREE.Vector3(-0.4, -5, -0.5);
        scale = 0.6;
      } else {
        // Waiting in the stack behind the active card.
        target = new THREE.Vector3(0, 0.15 - stackDepth * 0.03, -0.05 - stackDepth * 0.03);
        rotZ = (index - 2) * 0.02;
      }
      const damp = 1 - Math.exp(-delta * 9);
      g.position.lerp(target, damp);
      g.rotation.x += (rotX - g.rotation.x) * damp;
      g.rotation.y += (rotY - g.rotation.y) * (isActive ? 1 : damp);
      g.rotation.z += (rotZ - g.rotation.z) * damp;
      g.scale.lerp(new THREE.Vector3(scale, scale, scale), damp);
      g.renderOrder = isActive ? 10 : 5 - stackDepth;
    });
  });

  // Start a flip when a card becomes active and revealed for the first time.
  useEffect(() => {
    const card = props.cards[props.activeIndex];
    if (!card || !props.revealed.has(card.id) || flips.current.has(card.id)) return;
    flips.current.set(card.id, { start: clock.current, seconds: FLIP_SECONDS[card.tier], landed: false });
  }, [props.activeIndex, props.revealed, props.cards]);

  return (
    <group ref={root}>
      <ambientLight intensity={1.1} />
      <directionalLight position={[2, 4, 5]} intensity={1.4} />
      <mesh ref={burst} material={burstMaterial}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={shadow} position={[0, -2.35, -0.6]} rotation={[-Math.PI / 2.6, 0, 0]} material={shadowMaterial}>
        <planeGeometry args={[4.2, 2.2]} />
      </mesh>
    </group>
  );
}

export function PackScene(props: SceneProps) {
  return (
    <Canvas
      className="stage-canvas"
      dpr={[1, 2]}
      camera={{ fov: 35, position: [0, 0, 6.2] }}
      gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <Stage {...props} />
    </Canvas>
  );
}
