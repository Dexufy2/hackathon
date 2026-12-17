// Policy World's sound: short effects synthesized with the Web Audio API, so there are no audio files, no package
// and no network. Quiet by default (master gain 0.25) and remembered as muted or not in localStorage.
//
// Sound plays only while Explore (step 8) is on screen: ExploreScreen calls attach() on mount and the returned
// detach() on unmount, and every effect is a no-op while nothing is attached. Browsers allow audio only after a user
// gesture, so the AudioContext is created on the first key or click after attach(). Where AudioContext is missing
// (tests, old browsers) or throws, every call quietly does nothing.

import type { PolicyVersion } from '../types';

const MASTER_GAIN = 0.25;
const STORAGE_KEY = 'civic-zero.policy-world.muted';

type Listener = () => void;

interface Hum {
  low: OscillatorNode;
  high: OscillatorNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

function readMuted(): boolean {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeMuted(muted: boolean): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Private windows and blocked storage: the choice lasts for this visit only.
  }
}

function audioContextClass(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as { AudioContext?: new () => AudioContext; webkitAudioContext?: new () => AudioContext };
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

export class WorldSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private hum: Hum | null = null;
  private muted = readMuted();
  private active = 0;
  private readonly listeners = new Set<Listener>();

  readonly isMuted = (): boolean => this.muted;

  readonly subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly setMuted = (muted: boolean): void => {
    if (this.muted === muted) return;
    this.muted = muted;
    writeMuted(muted);
    if (muted) this.engine(null);
    for (const listener of this.listeners) listener();
  };

  readonly toggleMuted = (): void => this.setMuted(!this.muted);

  /** Turns sound on for the Explore screen; the first key or click afterwards starts the audio context. */
  attach(): () => void {
    this.active += 1;
    const unlock = () => this.unlock();
    window.addEventListener('keydown', unlock, true);
    window.addEventListener('pointerdown', unlock, true);
    let detached = false;
    return () => {
      if (detached) return;
      detached = true;
      window.removeEventListener('keydown', unlock, true);
      window.removeEventListener('pointerdown', unlock, true);
      this.active = Math.max(0, this.active - 1);
      if (this.active === 0) {
        this.engine(null);
        try {
          void this.ctx?.suspend().catch(() => undefined);
        } catch {
          // Nothing to suspend.
        }
      }
    };
  }

  private unlock(): void {
    if (this.active === 0) return;
    try {
      if (!this.ctx) {
        const Ctor = audioContextClass();
        if (!Ctor) return;
        const ctx = new Ctor();
        const master = ctx.createGain();
        master.gain.value = MASTER_GAIN;
        master.connect(ctx.destination);
        this.ctx = ctx;
        this.master = master;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  /** The context and master bus when a sound may play now, else null. */
  private out(): { ctx: AudioContext; master: GainNode } | null {
    if (this.muted || this.active === 0 || !this.ctx || !this.master || this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, master: this.master };
  }

  private play(draw: (ctx: AudioContext, master: GainNode, now: number) => void): void {
    const out = this.out();
    if (!out) return;
    try {
      draw(out.ctx, out.master, out.ctx.currentTime);
    } catch {
      // A sound that fails to build is skipped; the game goes on.
    }
  }

  private noiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noise) {
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      this.noise = buffer;
    }
    return this.noise;
  }

  /** A note with a quick attack and an exponential fade. */
  private tone(
    ctx: AudioContext,
    dest: AudioNode,
    at: number,
    { freq, to, dur, type = 'sine', peak = 0.3 }: { freq: number; to?: number; dur: number; type?: OscillatorType; peak?: number },
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, at + dur);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(dest);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  /** A filtered burst of noise. */
  private burst(
    ctx: AudioContext,
    dest: AudioNode,
    at: number,
    { dur, freq, filter = 'lowpass', peak = 0.3, sweepTo }: { dur: number; freq: number; filter?: BiquadFilterType; peak?: number; sweepTo?: number },
  ): void {
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer(ctx);
    const biquad = ctx.createBiquadFilter();
    biquad.type = filter;
    biquad.frequency.setValueAtTime(freq, at);
    if (sweepTo) biquad.frequency.exponentialRampToValueAtTime(sweepTo, at + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + Math.min(0.02, dur / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    source.connect(biquad).connect(gain).connect(dest);
    source.start(at, Math.random() * 0.2);
    source.stop(at + dur + 0.05);
  }

  /** One soft footstep. */
  footstep(): void {
    this.play((ctx, master, now) => {
      this.burst(ctx, master, now, { dur: 0.07, freq: 520 + Math.random() * 260, peak: 0.22 });
    });
  }

  /** A car door closing. */
  door(): void {
    this.play((ctx, master, now) => {
      this.burst(ctx, master, now, { dur: 0.05, freq: 1800, filter: 'bandpass', peak: 0.15 });
      this.burst(ctx, master, now + 0.04, { dur: 0.16, freq: 260, peak: 0.5 });
      this.tone(ctx, master, now + 0.04, { freq: 110, to: 60, dur: 0.14, type: 'triangle', peak: 0.3 });
    });
  }

  /** A pleasant two-note chime for a stop the citizen passes. */
  chime(): void {
    this.play((ctx, master, now) => {
      this.tone(ctx, master, now, { freq: 880, dur: 0.7, peak: 0.28 });
      this.tone(ctx, master, now + 0.11, { freq: 1318.5, dur: 0.9, peak: 0.24 });
    });
  }

  /** A soft low falling tone for a stop that blocks the citizen. */
  blocked(): void {
    this.play((ctx, master, now) => {
      this.tone(ctx, master, now, { freq: 220, to: 165, dur: 0.6, type: 'triangle', peak: 0.3 });
      this.tone(ctx, master, now, { freq: 110, to: 82, dur: 0.6, peak: 0.2 });
    });
  }

  /** A distinct cue for switching the policy version: bright upward triad on amended, soft neutral tone on original. */
  whoosh(version?: PolicyVersion): void {
    this.play((ctx, master, now) => {
      if (version === 'amended') {
        const triad = [523.25, 659.25, 783.99];
        triad.forEach((freq, index) => {
          this.tone(ctx, master, now + index * 0.06, { freq, dur: 0.28, type: 'triangle', peak: 0.22 });
        });
      } else if (version === 'original') {
        this.tone(ctx, master, now, { freq: 440, to: 392, dur: 0.24, type: 'sine', peak: 0.18 });
      } else {
        this.burst(ctx, master, now, { dur: 0.5, freq: 350, filter: 'bandpass', peak: 0.45, sweepTo: 2600 });
      }
    });
  }

  /** A small rising fanfare for an ending where the citizen receives aid. */
  fanfare(): void {
    this.play((ctx, master, now) => {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, index) => {
        const last = index === notes.length - 1;
        this.tone(ctx, master, now + index * 0.13, { freq, dur: last ? 0.9 : 0.24, type: 'triangle', peak: last ? 0.3 : 0.24 });
      });
    });
  }

  /** The engine hum while driving: level 0..1 follows speed; null stops it. Cheap to call every frame. */
  engine(level: number | null): void {
    const out = level === null ? null : this.out();
    if (!out || level === null) {
      this.stopHum();
      return;
    }
    try {
      const { ctx, master } = out;
      const hum = this.hum ?? this.startHum(ctx, master);
      const speed = Math.min(1, Math.max(0, level));
      const now = ctx.currentTime;
      hum.low.frequency.setTargetAtTime(48 + speed * 62, now, 0.12);
      hum.high.frequency.setTargetAtTime(96 + speed * 124, now, 0.12);
      hum.filter.frequency.setTargetAtTime(240 + speed * 520, now, 0.12);
      hum.gain.gain.setTargetAtTime(0.09 + speed * 0.12, now, 0.15);
    } catch {
      this.stopHum();
    }
  }

  private startHum(ctx: AudioContext, master: GainNode): Hum {
    const low = ctx.createOscillator();
    const high = ctx.createOscillator();
    low.type = 'sawtooth';
    high.type = 'sine';
    low.frequency.value = 48;
    high.frequency.value = 96;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    low.connect(filter);
    high.connect(filter);
    filter.connect(gain).connect(master);
    low.start();
    high.start();
    this.hum = { low, high, filter, gain };
    return this.hum;
  }

  private stopHum(): void {
    const hum = this.hum;
    if (!hum) return;
    this.hum = null;
    try {
      const at = hum.gain.context.currentTime;
      hum.gain.gain.setTargetAtTime(0.0001, at, 0.06);
      hum.low.stop(at + 0.3);
      hum.high.stop(at + 0.3);
    } catch {
      // Already stopped.
    }
  }
}

/** The one sound player for Policy World, shared by the engine and the HUD. */
export const worldSound = new WorldSound();
