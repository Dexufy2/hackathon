import { afterEach, describe, expect, it, vi } from 'vitest';
import { WorldSound } from './audio';

// A stand-in AudioContext that counts the sounds it is asked to build.
function fakeAudioContext() {
  const built = { oscillators: 0, sources: 0 };
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn() });
  const node = () => ({ connect: vi.fn((next: unknown) => next), gain: param(), frequency: param(), context: { currentTime: 0 } });
  class FakeContext {
    state = 'running';
    currentTime = 0;
    sampleRate = 8000;
    destination = node();
    createGain = () => node();
    createBiquadFilter = () => ({ ...node(), type: 'lowpass' });
    createOscillator = () => {
      built.oscillators += 1;
      return { ...node(), type: 'sine', start: vi.fn(), stop: vi.fn() };
    };
    createBufferSource = () => {
      built.sources += 1;
      return { ...node(), buffer: null, start: vi.fn(), stop: vi.fn() };
    };
    createBuffer = (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) });
    resume = () => Promise.resolve();
    suspend = () => Promise.resolve();
  }
  return { FakeContext, built };
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('WorldSound', () => {
  it('does nothing and never throws without an AudioContext', () => {
    vi.stubGlobal('AudioContext', undefined);
    const sound = new WorldSound();
    const detach = sound.attach();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
    expect(() => {
      sound.footstep();
      sound.door();
      sound.chime();
      sound.blocked();
      sound.whoosh();
      sound.fanfare();
      sound.engine(0.5);
      sound.engine(null);
    }).not.toThrow();
    detach();
  });

  it('plays only while attached, after the first key, and not when muted', () => {
    const { FakeContext, built } = fakeAudioContext();
    vi.stubGlobal('AudioContext', FakeContext);
    const sound = new WorldSound();

    sound.chime();
    expect(built.oscillators).toBe(0);

    const detach = sound.attach();
    sound.chime();
    expect(built.oscillators).toBe(0);

    window.dispatchEvent(new PointerEvent('pointerdown'));
    sound.chime();
    expect(built.oscillators).toBe(2);

    sound.setMuted(true);
    sound.whoosh();
    expect(built.sources).toBe(0);

    sound.setMuted(false);
    detach();
    sound.whoosh();
    expect(built.sources).toBe(0);
  });

  it('remembers the muted choice in localStorage', () => {
    const first = new WorldSound();
    expect(first.isMuted()).toBe(false);
    const listener = vi.fn();
    first.subscribe(listener);
    first.toggleMuted();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(new WorldSound().isMuted()).toBe(true);
  });
});
