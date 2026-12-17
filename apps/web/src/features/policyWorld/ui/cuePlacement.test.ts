import { describe, expect, it } from 'vitest';
import { placeCue } from './cuePlacement';

// The compass chevron: hidden while the next stop is in view or close by, on the matching edge when it is not.

const map = (station: { x: number; y: number }, yaw = 0) => ({
  player: { x: 0, y: 0 },
  stations: [{ x: -50, y: -50, state: 'done' as const }, { ...station, state: 'next' as const }],
  view: { yaw, fov: 52 },
});

describe('placeCue', () => {
  it('stays hidden while the next stop is straight ahead or close by', () => {
    expect(placeCue(map({ x: 0, y: -400 }), 800, 600)).toBeNull();
    expect(placeCue(map({ x: 10, y: 10 }), 800, 600)).toBeNull();
  });

  it('points right from the right edge when the stop is to the right, and down when it is behind', () => {
    const right = placeCue(map({ x: 400, y: 0 }), 800, 600)!;
    expect(right.stop).toBe(2);
    expect(right.rotate).toBeCloseTo(90);
    expect(right.left).toBeCloseTo(770);
    const behind = placeCue(map({ x: 0, y: 400 }), 800, 600)!;
    expect(Math.abs(behind.rotate)).toBeCloseTo(180);
    expect(behind.top).toBeCloseTo(600 - 84);
  });

  it('follows the camera: a stop to the east is ahead once the camera faces east', () => {
    expect(placeCue(map({ x: 400, y: 0 }, -Math.PI / 2), 800, 600)).toBeNull();
    expect(placeCue(map({ x: 400, y: 0 }, Math.PI / 2), 800, 600)!.rotate).toBeCloseTo(180);
  });

  it('needs a walk in progress', () => {
    expect(placeCue({ ...map({ x: 400, y: 0 }), player: null }, 800, 600)).toBeNull();
    expect(placeCue({ ...map({ x: 400, y: 0 }), stations: [] }, 800, 600)).toBeNull();
  });
});
