import { PLAYER_RADIUS, STATION_RADIUS, type ColliderBox, type Vec2, type WorldBounds } from './physics';

/** Find a clear walk to interaction range. Test segments against expanded building and tree bounds. */
export function walkingRoute(from: Vec2, to: Vec2, boxes: ColliderBox[], bounds: WorldBounds): Vec2[] {
  const gap = (p: Vec2) => Math.hypot(p.x - to.x, p.z - to.z);
  if (gap(from) <= STATION_RADIUS) return [];
  const margin = PLAYER_RADIUS - 1e-6;
  const obstacles = boxes.map((b) => ({
    minX: b.minX - margin, maxX: b.maxX + margin,
    minZ: b.minZ - margin, maxZ: b.maxZ + margin,
  }));

  function clear(a: Vec2, b: Vec2): boolean {
    for (const box of obstacles) {
      if (Math.max(a.x, b.x) <= box.minX || Math.min(a.x, b.x) >= box.maxX ||
          Math.max(a.z, b.z) <= box.minZ || Math.min(a.z, b.z) >= box.maxZ) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      if (dx === 0 || dz === 0) return false;
      const x1 = (box.minX - a.x) / dx;
      const x2 = (box.maxX - a.x) / dx;
      const z1 = (box.minZ - a.z) / dz;
      const z2 = (box.maxZ - a.z) / dz;
      if (Math.max(0, Math.min(x1, x2), Math.min(z1, z2)) < Math.min(1, Math.max(x1, x2), Math.max(z1, z2))) return false;
    }
    return true;
  }

  // Most legs cross open paving. Only search for a detour if a building cuts across the route.
  if (clear(from, to)) return [to];
  const queue = [from];
  const parents = [-1];
  const seen = new Set([0]);
  const stride = Math.ceil(bounds.maxX) + 1;
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i]!;
    if (gap(here) < STATION_RADIUS - 1 || clear(here, to)) {
      const path = gap(here) < STATION_RADIUS - 1 ? [] : [to];
      let at = i;
      while (at > 0) {
        path.push(queue[at]!);
        const end = at;
        at = parents[at]!;
        while (at > 0 && clear(queue[parents[at]!]!, queue[end]!)) at = parents[at]!;
      }
      return path.reverse();
    }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const p = { x: here.x + dx, z: here.z + dz };
      const key = Math.round(p.z - from.z) * stride + Math.round(p.x - from.x);
      if (seen.has(key) || p.x < bounds.minX + margin || p.x > bounds.maxX - margin ||
          p.z < bounds.minZ + margin || p.z > bounds.maxZ - margin || !clear(here, p)) continue;
      seen.add(key);
      parents.push(i);
      queue.push(p);
    }
  }
  return [];
}
