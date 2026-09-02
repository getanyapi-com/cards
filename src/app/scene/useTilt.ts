import { useEffect, useRef } from 'react';

export interface Tilt {
  x: number;
  y: number;
}

// Where the viewer is "holding" the card: pointer position over the stage on
// desktop, device orientation on a phone. Values are -1..1 and the scene damps
// them, so this hook only reports the raw target.
export function useTilt(element: React.RefObject<HTMLElement | null>): React.MutableRefObject<Tilt> {
  const target = useRef<Tilt>({ x: 0, y: 0 });
  useEffect(() => {
    const el = element.current;
    if (!el) return;
    let pointerActive = false;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      target.current = {
        x: ((e.clientX - r.left) / r.width) * 2 - 1,
        y: -(((e.clientY - r.top) / r.height) * 2 - 1),
      };
      pointerActive = true;
    };
    const onLeave = () => {
      target.current = { x: 0, y: 0 };
      pointerActive = false;
    };
    let base: { beta: number; gamma: number } | null = null;
    const onOrient = (e: DeviceOrientationEvent) => {
      if (pointerActive || e.beta === null || e.gamma === null) return;
      // Calibrate to the first reading so the resting pose is centered
      // whatever angle the phone is held at.
      if (!base) base = { beta: e.beta, gamma: e.gamma };
      const x = Math.max(-1, Math.min(1, (e.gamma - base.gamma) / 25));
      const y = Math.max(-1, Math.min(1, (e.beta - base.beta) / 25));
      target.current = { x, y: -y };
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    el.addEventListener('pointerup', onLeave);
    window.addEventListener('deviceorientation', onOrient);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('pointerup', onLeave);
      window.removeEventListener('deviceorientation', onOrient);
    };
  }, [element]);
  return target;
}

// iOS requires a user gesture before orientation events flow.
export async function requestMotionAccess(): Promise<void> {
  const ctor = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
  if (typeof ctor.requestPermission === 'function') {
    try {
      await ctor.requestPermission();
    } catch {
      // Denied or unavailable; the pointer path still works.
    }
  }
}
