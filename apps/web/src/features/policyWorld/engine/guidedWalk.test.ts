import { describe, expect, it } from 'vitest';
import { walkingRoute } from './guidedWalk';
import { STATION_RADIUS } from './physics';

const bounds = { minX: 0, minZ: 0, maxX: 35, maxZ: 30 };
const from = { x: 3, z: 10 };
const to = { x: 28, z: 10 };

describe('guided walks', () => {
  it('walks straight over open paving and stops within reach', () => {
    expect(walkingRoute(from, to, [], bounds)).toEqual([to]);
    expect(walkingRoute({ x: 26, z: 10 }, to, [], bounds)).toEqual([]);
  });

  it('walks around a building without cutting its corners', () => {
    const building = { minX: 10, maxX: 20, minZ: 5, maxZ: 15 };
    const path = walkingRoute(from, to, [building], bounds);
    let start = from;
    for (const p of path) {
      for (let i = 0; i <= 100; i++) {
        const x = start.x + (p.x - start.x) * i / 100;
        const z = start.z + (p.z - start.z) * i / 100;
        expect(x < 9.53 || x > 20.47 || z < 4.53 || z > 15.47).toBe(true);
      }
      start = p;
    }
    expect(Math.hypot(start.x - to.x, start.z - to.z)).toBeLessThan(STATION_RADIUS);
  });
});
