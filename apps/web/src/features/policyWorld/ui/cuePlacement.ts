import type { MinimapData } from '../engine';

// Where the next-stop cue sits on the town's edge and which way it points, from the engine's minimap snapshot: the
// player, the stops and the camera's facing. Kept apart from the component so it can be tested without a canvas.

/** Where the cue sits and which way it points, or null when the next stop needs no cue. */
export interface CuePlacement {
  left: number;
  top: number;
  /** Clockwise from straight up, in degrees. */
  rotate: number;
  /** The next stop's number, 1-based. */
  stop: number;
}

/** Room kept clear at each edge of the town: the controls hint at the top and the walk button at the bottom. */
export interface CueInsets { top: number; right: number; bottom: number; left: number }

export const DEFAULT_INSETS: CueInsets = { top: 60, right: 30, bottom: 84, left: 30 };
/** Closer than this many map pixels (about 4 m), the stop's own E prompt takes over. */
const NEAR = 32;
/** The cue shows once the stop is this share of the half field of view off centre, just before it leaves the screen. */
const EDGE = 0.9;

/**
 * Places the cue for one snapshot of the town `width` × `height` pixels: on the edge of the town in the direction of
 * the next stop, seen from the camera. Null when there is no next stop, the stop is close, or it is already in view.
 */
export function placeCue(map: Pick<MinimapData, 'player' | 'stations' | 'view'>, width: number, height: number, insets: CueInsets = DEFAULT_INSETS): CuePlacement | null {
  const index = map.stations.findIndex((station) => station.state === 'next');
  const next = map.stations[index];
  if (!map.player || !next || width < 2 || height < 2) return null;
  const dx = next.x - map.player.x;
  const dy = next.y - map.player.y;
  if (Math.hypot(dx, dy) < NEAR) return null;
  const { yaw, fov } = map.view;
  const ahead = -dx * Math.sin(yaw) - dy * Math.cos(yaw);
  const right = dx * Math.cos(yaw) - dy * Math.sin(yaw);
  const angle = Math.atan2(right, ahead);
  const halfFov = Math.atan(Math.tan((fov * Math.PI) / 360) * (width / height));
  if (Math.abs(angle) < halfFov * EDGE) return null;

  // From the centre of the town, along the direction on screen, to the first edge of the clear area.
  const x = Math.sin(angle);
  const y = -Math.cos(angle);
  const cx = (insets.left + width - insets.right) / 2;
  const cy = (insets.top + height - insets.bottom) / 2;
  const reachX = x > 0 ? width - insets.right - cx : cx - insets.left;
  const reachY = y > 0 ? height - insets.bottom - cy : cy - insets.top;
  const reach = Math.min(x === 0 ? Infinity : reachX / Math.abs(x), y === 0 ? Infinity : reachY / Math.abs(y));
  return { left: cx + x * reach, top: cy + y * reach, rotate: (angle * 180) / Math.PI, stop: index + 1 };
}
