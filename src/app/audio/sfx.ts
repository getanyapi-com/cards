import type { Tier } from '@shared/contract';

// Every sound is synthesized, so the repo ships no audio files and each cue is
// short and dry: fast attack, quick decay, a touch of delay on the chimes.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function unlockAudio(): void {
  ac();
}

export function setMuted(value: boolean): void {
  muted = value;
  if (master) master.gain.value = value ? 0 : 0.8;
}

export function isMuted(): boolean {
  return muted;
}

function noiseBuffer(c: AudioContext, seconds: number): AudioBuffer {
  const buffer = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function env(g: GainNode, t: number, peak: number, attack: number, decay: number): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

// A foil pouch ripping: filtered noise sweeping down with crackle on top.
export function playTear(): void {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 0.6);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(2600, t);
  bp.frequency.exponentialRampToValueAtTime(500, t + 0.45);
  const g = c.createGain();
  env(g, t, 0.9, 0.012, 0.5);
  src.connect(bp).connect(g).connect(master);
  src.start(t);
  for (let i = 0; i < 14; i++) {
    const ct = t + 0.02 + Math.random() * 0.4;
    const s = c.createBufferSource();
    s.buffer = noiseBuffer(c, 0.03);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3000 + Math.random() * 4000;
    const cg = c.createGain();
    env(cg, ct, 0.5, 0.002, 0.03);
    s.connect(hp).connect(cg).connect(master);
    s.start(ct);
  }
}

// A card sliding out of the stack.
export function playDeal(): void {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime;
  const s = c.createBufferSource();
  s.buffer = noiseBuffer(c, 0.18);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 0.8;
  bp.frequency.setValueAtTime(900, t);
  bp.frequency.exponentialRampToValueAtTime(3000, t + 0.15);
  const g = c.createGain();
  env(g, t, 0.35, 0.02, 0.16);
  s.connect(bp).connect(g).connect(master);
  s.start(t);
}

// The flip: a snap of card stock and a low thump when it lands.
export function playFlip(): void {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime;
  const s = c.createBufferSource();
  s.buffer = noiseBuffer(c, 0.07);
  const hp = c.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1800;
  const g = c.createGain();
  env(g, t, 0.6, 0.003, 0.06);
  s.connect(hp).connect(g).connect(master);
  s.start(t);
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(190, t + 0.03);
  o.frequency.exponentialRampToValueAtTime(55, t + 0.14);
  const og = c.createGain();
  env(og, t + 0.03, 0.5, 0.004, 0.13);
  o.connect(og).connect(master);
  o.start(t + 0.03);
  o.stop(t + 0.2);
}

function tone(c: AudioContext, out: AudioNode, freq: number, t: number, peak: number, decay: number, type: OscillatorType = 'triangle'): void {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  const g = c.createGain();
  env(g, t, peak, 0.008, decay);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + decay + 0.05);
}

function shimmerBus(c: AudioContext): AudioNode {
  const d = c.createDelay(1);
  d.delayTime.value = 0.19;
  const fb = c.createGain();
  fb.gain.value = 0.32;
  const wet = c.createGain();
  wet.gain.value = 0.45;
  d.connect(fb).connect(d);
  d.connect(wet).connect(master!);
  const input = c.createGain();
  input.connect(master!);
  input.connect(d);
  return input;
}

// The reveal cue rises with the tier: nothing for a common, one note for an
// uncommon, an arpeggio for a rare, a swell and sparkle for an ultra.
export function playReveal(tier: Tier): void {
  const c = ac();
  if (!c || !master || tier === 'common') return;
  const t = c.currentTime;
  const bus = shimmerBus(c);
  if (tier === 'uncommon') {
    tone(c, bus, 880, t, 0.35, 0.5);
    tone(c, bus, 1760, t, 0.12, 0.4, 'sine');
    return;
  }
  const notes = [659.25, 830.61, 987.77, 1318.5];
  notes.forEach((f, i) => {
    tone(c, bus, f, t + i * 0.09, 0.4, 0.7);
    tone(c, bus, f * 2, t + i * 0.09, 0.1, 0.5, 'sine');
  });
  if (tier === 'ultra') {
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(200, t);
    lp.frequency.exponentialRampToValueAtTime(3200, t + 1.2);
    const g = c.createGain();
    env(g, t, 0.35, 0.5, 1.6);
    lp.connect(g).connect(master);
    for (const f of [82.41, 82.41 * 1.005, 123.47]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(lp);
      o.start(t);
      o.stop(t + 2.3);
    }
    for (let i = 0; i < 18; i++) {
      tone(c, bus, 2000 + Math.random() * 3500, t + 0.4 + Math.random() * 1.2, 0.08, 0.25, 'sine');
    }
  }
}

export function playTick(): void {
  const c = ac();
  if (!c || !master) return;
  tone(c, master, 1200, c.currentTime, 0.12, 0.05, 'square');
}
