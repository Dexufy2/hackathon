import type { LandmarkLayout, Point, Rect, WorldLayout } from './layout';

// Pure 3D spatial, collision, movement, car kinematics, and third-person chase camera math.
// Zero Three.js or DOM dependencies so every formula is fast and deterministic in Vitest.
//
// Coordinate convention (Three.js right-handed Y-up):
//   +X = East (right when facing North)
//   -Z = North (straight ahead at heading = 0)
//   +Z = South (behind at heading = 0)
//   heading = 0 faces -Z; positive heading turns counter-clockwise (left / West).
//   Forward unit vector for heading h: (-sin(h), -cos(h))
//   Right   unit vector for heading h: ( cos(h), -sin(h))

/** 1 tile = 32 layout px = 4.0 meters in 3D world space. */
export const WORLD_SCALE = 1 / 8;

export const PLAYER_RADIUS = 0.48;
export const PLAYER_WALK_SPEED = 8.4;

export const CAR_RADIUS = 1.45;
export const CAR_MAX_SPEED = 18.5;
export const CAR_MAX_REVERSE = -7.5;
export const CAR_ACCEL = 16.0;
export const CAR_BRAKE = 26.0;
export const CAR_DRAG = 5.5;
export const CAR_TURN_RATE = 2.25;
export const CAR_WHEEL_RADIUS = 0.38;

export const TALK_RADIUS = 4.2;
/** On foot: how close the player's centre must be to a journey stop to open it (reaches a car parked at the stop). */
export const STATION_RADIUS = 4.6;
/** In the car: the same reach measured from the car's wider body, so a car parked against a stop's building still opens it. */
export const CAR_STATION_RADIUS = STATION_RADIUS + (CAR_RADIUS - PLAYER_RADIUS);
export const CAR_INTERACT_RADIUS = 6.2;
/** Tighter door-side radius for showing the floating "[F] Drive car" prompt so spawn does not open on a car prompt. */
export const CAR_PROMPT_RADIUS = 3.4;

/** Longest single simulation step (s). Longer frames are split into substeps no longer than this. */
export const SIM_MAX_STEP = 0.05;
/** Most real time one frame may advance the town (s), so a tab that was in the background does not jump ahead. */
export const SIM_MAX_FRAME = 0.25;

export const CAM_MIN_PITCH = (15 * Math.PI) / 180;
export const CAM_MAX_PITCH = (55 * Math.PI) / 180;
export const CAM_DEFAULT_PITCH = (21 * Math.PI) / 180;

export const FP_MIN_PITCH = (-22 * Math.PI) / 180;
export const FP_MAX_PITCH = (32 * Math.PI) / 180;
export const FP_DEFAULT_PITCH = (2 * Math.PI) / 180;
export const FP_EYE_HEIGHT = 1.65;
export const FP_CAR_EYE_HEIGHT = 1.52;
export const FP_CAR_HOOD_FORWARD = 1.08;

export type CameraMode = 'first' | 'third';

export interface Vec2 { x: number; z: number }

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface FootInput {
  forward: number; // +1 forward (W/Up), -1 backward (S/Down)
  right: number;   // +1 right (D/Right), -1 left (A/Left)
}

export interface FootState {
  x: number;
  z: number;
  heading: number;
  speed: number;
  walkCycle: number;
}

export interface CarInput {
  throttle: number; // +1 accelerate (W/Up), -1 brake/reverse (S/Down)
  steer: number;    // +1 steer left (A/Left), -1 steer right (D/Right)
}

export interface CarState {
  x: number;
  z: number;
  heading: number;
  speed: number;
  steerAngle: number;
  wheelSpin: number;
}

/** Converts a 2D layout pixel point into a 3D (x, z) meter point. */
export function pxToWorld(point: Point): Vec2 {
  return { x: point.x * WORLD_SCALE, z: point.y * WORLD_SCALE };
}

/** Converts a 3D (x, z) meter point back into 2D layout pixel coordinates (for minimap). */
export function worldToPx(point: Vec2): Point {
  return { x: point.x / WORLD_SCALE, y: point.z / WORLD_SCALE };
}

/** Converts a 2D layout rect into a 3D AABB collider with optional inset in meters. */
export function rectToCollider(rect: Rect, inset = 0): ColliderBox {
  return {
    minX: rect.x * WORLD_SCALE + inset,
    maxX: (rect.x + rect.w) * WORLD_SCALE - inset,
    minZ: rect.y * WORLD_SCALE + inset,
    maxZ: (rect.y + rect.h) * WORLD_SCALE - inset,
  };
}

/** Builds all solid static AABB colliders for the town (civic landmarks, houses, trees, ponds). */
export function buildColliders(layout: WorldLayout): ColliderBox[] {
  const boxes: ColliderBox[] = [];
  for (const landmark of layout.landmarks) {
    boxes.push(rectToCollider(landmark.rect, 0.25));
  }
  for (const house of layout.houses) {
    boxes.push(rectToCollider(house.rect, 0.25));
  }
  for (const pond of layout.ponds) {
    boxes.push(rectToCollider(pond, 0.1));
  }
  for (const tree of layout.trees) {
    const pos = pxToWorld(tree);
    const trunk = 0.65;
    boxes.push({ minX: pos.x - trunk, maxX: pos.x + trunk, minZ: pos.z - trunk, maxZ: pos.z + trunk });
  }
  return boxes;
}

/** Playable world bounds with a small margin inside the map edges. */
export function worldBounds(layout: WorldLayout): WorldBounds {
  const margin = 1.5;
  return {
    minX: margin,
    maxX: layout.width * WORLD_SCALE - margin,
    minZ: margin,
    maxZ: layout.height * WORLD_SCALE - margin,
  };
}

/** Clamps a number to [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Splits one frame's elapsed time into equal simulation substeps of at most SIM_MAX_STEP. Slow frames (an older
 * laptop, or software WebGL in a headless browser) then keep real-time pace instead of the town moving in slow motion,
 * while each step stays short enough for collisions to hold.
 */
export function frameSubsteps(frameSec: number): { steps: number; dt: number } {
  const total = Number.isFinite(frameSec) ? clamp(frameSec, 0, SIM_MAX_FRAME) : 0;
  if (total <= 0) return { steps: 0, dt: 0 };
  const steps = Math.max(1, Math.ceil(total / SIM_MAX_STEP - 1e-9));
  return { steps, dt: total / steps };
}

/** Shortest signed angular difference from `a` to `b` in [-PI, PI]. */
export function angleDiff(a: number, b: number): number {
  let diff = (b - a) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** Smoothly interpolates angle `current` toward `target` by factor `t` in [0, 1]. */
export function lerpAngle(current: number, target: number, t: number): number {
  return current + angleDiff(current, target) * clamp(t, 0, 1);
}

/** Resolves a moving circle against all static AABB colliders and clamps inside world bounds. */
export function resolveCircleCollisions(
  x: number,
  z: number,
  radius: number,
  colliders: readonly ColliderBox[],
  bounds: WorldBounds,
): { x: number; z: number; collided: boolean } {
  let cx = clamp(x, bounds.minX + radius, bounds.maxX - radius);
  let cz = clamp(z, bounds.minZ + radius, bounds.maxZ - radius);
  let collided = cx !== x || cz !== z;

  // Two relaxation passes prevent corner tunnelling when two boxes meet.
  for (let pass = 0; pass < 2; pass += 1) {
    for (const box of colliders) {
      const closestX = clamp(cx, box.minX, box.maxX);
      const closestZ = clamp(cz, box.minZ, box.maxZ);
      const dx = cx - closestX;
      const dz = cz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq >= radius * radius) continue;

      collided = true;
      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        cx += (dx / dist) * push;
        cz += (dz / dist) * push;
      } else {
        // Circle centre is inside the box; push out along the shallowest axis.
        const toLeft = cx - box.minX;
        const toRight = box.maxX - cx;
        const toTop = cz - box.minZ;
        const toBottom = box.maxZ - cz;
        const minPen = Math.min(toLeft, toRight, toTop, toBottom);
        if (minPen === toLeft) cx = box.minX - radius;
        else if (minPen === toRight) cx = box.maxX + radius;
        else if (minPen === toTop) cz = box.minZ - radius;
        else cz = box.maxZ + radius;
      }
    }
    cx = clamp(cx, bounds.minX + radius, bounds.maxX - radius);
    cz = clamp(cz, bounds.minZ + radius, bounds.maxZ - radius);
  }

  return { x: cx, z: cz, collided };
}

/** Advances on-foot third-person movement relative to the camera's yaw. */
export function stepFootMovement(
  state: FootState,
  input: FootInput,
  camYaw: number,
  dt: number,
  colliders: readonly ColliderBox[],
  bounds: WorldBounds,
): FootState {
  const forwardX = -Math.sin(camYaw);
  const forwardZ = -Math.cos(camYaw);
  const rightX = Math.cos(camYaw);
  const rightZ = -Math.sin(camYaw);

  let mx = forwardX * input.forward + rightX * input.right;
  let mz = forwardZ * input.forward + rightZ * input.right;
  const len = Math.hypot(mx, mz);

  if (len < 1e-4) {
    return { ...state, speed: 0 };
  }

  mx /= len;
  mz /= len;
  const nextX = state.x + mx * PLAYER_WALK_SPEED * dt;
  const nextZ = state.z + mz * PLAYER_WALK_SPEED * dt;
  const resolved = resolveCircleCollisions(nextX, nextZ, PLAYER_RADIUS, colliders, bounds);

  const targetHeading = Math.atan2(-mx, -mz);
  const heading = lerpAngle(state.heading, targetHeading, 1 - Math.exp(-14 * dt));
  const moved = Math.hypot(resolved.x - state.x, resolved.z - state.z);
  const actualSpeed = dt > 0 ? moved / dt : 0;

  return {
    x: resolved.x,
    z: resolved.z,
    heading,
    speed: actualSpeed,
    walkCycle: state.walkCycle + actualSpeed * dt * 1.45,
  };
}

/**
 * The car's body as three circles along its length (rear, middle, front), in metres from its centre along its
 * heading. One circle as wide as the car left its nose and tail 0.8 m inside walls and porches.
 */
export const CAR_BODY_OFFSETS = [-1.25, 0, 1.25] as const;
/** Each body circle's radius: half the car's width plus a hand's width (m). */
export const CAR_BODY_RADIUS = 1.12;

/** Pushes the whole car body (all three circles) clear of the colliders and inside the bounds. */
export function resolveCarBody(
  x: number,
  z: number,
  heading: number,
  colliders: readonly ColliderBox[],
  bounds: WorldBounds,
): { x: number; z: number; collided: boolean } {
  const fwdX = -Math.sin(heading);
  const fwdZ = -Math.cos(heading);
  let cx = x;
  let cz = z;
  let collided = false;
  for (let pass = 0; pass < 3; pass += 1) {
    let moved = false;
    for (const offset of CAR_BODY_OFFSETS) {
      const px = cx + fwdX * offset;
      const pz = cz + fwdZ * offset;
      const out = resolveCircleCollisions(px, pz, CAR_BODY_RADIUS, colliders, bounds);
      if (!out.collided) continue;
      collided = true;
      moved = true;
      cx += out.x - px;
      cz += out.z - pz;
    }
    if (!moved) break;
  }
  return { x: cx, z: cz, collided };
}

/** Below this speed a held throttle still lets the wheel turn the car, so it can always steer off a wall (m/s). */
const CAR_CREEP_SPEED = 1.6;

/**
 * Advances arcade civic car physics: smooth steering, turning radius and drag. Against a wall or porch the car keeps
 * the part of its speed that runs along the wall, so it slides off instead of sticking, and a head-on hit bumps it
 * back a little. Held throttle always lets it turn, even when it is stopped against something.
 */
export function stepCarMovement(
  state: CarState,
  input: CarInput,
  dt: number,
  colliders: readonly ColliderBox[],
  bounds: WorldBounds,
): CarState {
  let speed = state.speed;

  if (input.throttle > 0) {
    const accel = speed < 0 ? CAR_BRAKE : CAR_ACCEL;
    speed = Math.min(CAR_MAX_SPEED, speed + accel * input.throttle * dt);
  } else if (input.throttle < 0) {
    const decel = speed > 0 ? CAR_BRAKE : CAR_ACCEL * 0.75;
    speed = Math.max(CAR_MAX_REVERSE, speed + decel * input.throttle * dt);
  } else {
    // Natural rolling drag toward zero
    if (Math.abs(speed) <= CAR_DRAG * dt) speed = 0;
    else speed -= Math.sign(speed) * CAR_DRAG * dt;
  }

  // Smooth visual wheel steering angle
  const targetSteer = input.steer * 0.45;
  const steerAngle = state.steerAngle + (targetSteer - state.steerAngle) * (1 - Math.exp(-12 * dt));

  // Steering turns the car while it moves (reversed when backing up), and while the throttle is held at a standstill.
  let heading = state.heading;
  const turning = Math.abs(speed) > 0.15 ? speed : input.throttle * CAR_CREEP_SPEED;
  if (Math.abs(turning) > 0.15 && Math.abs(input.steer) > 1e-3) {
    const speedFactor = clamp(Math.abs(turning) / 5.5, 0.25, 1.0);
    const reverseSign = turning >= 0 ? 1 : -1;
    heading += input.steer * CAR_TURN_RATE * speedFactor * reverseSign * dt;
  }

  const fwdX = -Math.sin(heading);
  const fwdZ = -Math.cos(heading);
  const resolved = resolveCarBody(state.x + fwdX * speed * dt, state.z + fwdZ * speed * dt, heading, colliders, bounds);

  if (resolved.collided && dt > 0 && Math.abs(speed) > 1e-3) {
    const mx = resolved.x - state.x;
    const mz = resolved.z - state.z;
    const made = Math.hypot(mx, mz) / dt;
    const along = ((mx * fwdX + mz * fwdZ) / dt) * Math.sign(speed);
    if (along > Math.abs(speed) * 0.3 && made > 0.2) {
      // A glancing touch: keep the speed the car made and turn it toward the wall's line, so it slides off.
      const slide = Math.atan2(-mx, -mz) + (speed < 0 ? Math.PI : 0);
      heading = lerpAngle(heading, slide, 0.3);
      speed = Math.sign(speed) * Math.min(Math.abs(speed), made) * 0.97;
    } else if (Math.abs(speed) > 4) {
      // A square hit: a small bump back, so the car never ends up pinned against the wall.
      speed = -Math.sign(speed) * Math.min(2.2, Math.abs(speed) * 0.18);
    } else {
      speed = 0;
    }
  }

  const wheelSpin = state.wheelSpin + (speed * dt) / CAR_WHEEL_RADIUS;
  return {
    x: resolved.x,
    z: resolved.z,
    heading,
    speed,
    steerAngle,
    wheelSpin,
  };
}

/**
 * Moves a person standing in the car's body out to its side, so the car never shows anyone inside it. `radius` is the
 * person's; returns null when they stand clear.
 */
export function pushClearOfCar(person: Vec2, car: Pick<CarState, 'x' | 'z' | 'heading'>, radius = 0.4): Vec2 | null {
  const fwdX = -Math.sin(car.heading);
  const fwdZ = -Math.cos(car.heading);
  const reach = CAR_BODY_RADIUS + radius;
  const rel = { x: person.x - car.x, z: person.z - car.z };
  const along = clamp(rel.x * fwdX + rel.z * fwdZ, CAR_BODY_OFFSETS[0], CAR_BODY_OFFSETS[2]);
  const dx = rel.x - fwdX * along;
  const dz = rel.z - fwdZ * along;
  const gap = Math.hypot(dx, dz);
  if (gap >= reach) return null;
  // Straight on the centre line: step out to the car's right (its kerb side).
  const nx = gap > 1e-4 ? dx / gap : Math.cos(car.heading);
  const nz = gap > 1e-4 ? dz / gap : -Math.sin(car.heading);
  return { x: car.x + fwdX * along + nx * reach, z: car.z + fwdZ * along + nz * reach };
}

/**
 * Pulls a chase camera in along its arm so it never stands inside or behind a wall: walks from the focus point out
 * towards the wanted position and stops just short of the first wall. Height shortens with the arm.
 */
export function clipCameraArm(
  focus: { x: number; y: number; z: number },
  wanted: { x: number; y: number; z: number },
  walls: readonly ColliderBox[],
  minArm = 1.6,
): { x: number; y: number; z: number } {
  const dx = wanted.x - focus.x;
  const dz = wanted.z - focus.z;
  const arm = Math.hypot(dx, dz);
  if (arm < 1e-3) return wanted;
  const clearance = 0.45;
  const step = 0.25;
  let free = arm;
  for (let d = step; d <= arm; d += step) {
    const x = focus.x + (dx * d) / arm;
    const z = focus.z + (dz * d) / arm;
    if (walls.some((b) => x > b.minX - clearance && x < b.maxX + clearance && z > b.minZ - clearance && z < b.maxZ + clearance)) {
      free = Math.max(minArm, d - step);
      break;
    }
  }
  if (free >= arm) return wanted;
  const k = free / arm;
  return { x: focus.x + dx * k, y: focus.y + (wanted.y - focus.y) * Math.max(k, 0.55), z: focus.z + dz * k };
}

/** Finds a collision-free exit spot beside the car's driver door (left side first, then right, rear, front). */
export function findCarExitPosition(
  car: CarState,
  colliders: readonly ColliderBox[],
  bounds: WorldBounds,
): Vec2 {
  // Left of car (driver door), right, rear, front
  const rightX = Math.cos(car.heading);
  const rightZ = -Math.sin(car.heading);
  const fwdX = -Math.sin(car.heading);
  const fwdZ = -Math.cos(car.heading);

  const candidates: Vec2[] = [
    { x: car.x - rightX * 2.35, z: car.z - rightZ * 2.35 },
    { x: car.x + rightX * 2.35, z: car.z + rightZ * 2.35 },
    { x: car.x - fwdX * 3.1, z: car.z - fwdZ * 3.1 },
    { x: car.x + fwdX * 3.1, z: car.z + fwdZ * 3.1 },
  ];

  for (const candidate of candidates) {
    const resolved = resolveCircleCollisions(candidate.x, candidate.z, PLAYER_RADIUS, colliders, bounds);
    if (!resolved.collided) return { x: resolved.x, z: resolved.z };
  }
  const fallback = resolveCircleCollisions(candidates[0]!.x, candidates[0]!.z, PLAYER_RADIUS, colliders, bounds);
  return { x: fallback.x, z: fallback.z };
}

export interface CameraPose {
  position: { x: number; y: number; z: number };
  lookAt: { x: number; y: number; z: number };
}

/** Computes a behind-the-shoulder third-person chase camera pose with pitch clamped to [15°, 55°]. */
export function computeChaseCamera(
  target: Vec2,
  yaw: number,
  pitch: number,
  driving: boolean,
): CameraPose {
  const clampedPitch = clamp(pitch, CAM_MIN_PITCH, CAM_MAX_PITCH);
  const dist = driving ? 11.4 : 7.8;
  const focusHeight = driving ? 1.55 : 1.75;
  // Subtle right-shoulder horizontal framing when walking (classic over-the-shoulder view)
  const shoulderOffset = driving ? 0 : 0.45;
  const rightX = Math.cos(yaw) * shoulderOffset;
  const rightZ = -Math.sin(yaw) * shoulderOffset;

  const horiz = Math.cos(clampedPitch) * dist;
  const camX = target.x + Math.sin(yaw) * horiz + rightX;
  const camY = Math.max(1.4, focusHeight + Math.sin(clampedPitch) * dist);
  const camZ = target.z + Math.cos(yaw) * horiz + rightZ;

  // Look slightly ahead of the character/car so the road and Stop 1 beacon fill the upper-middle viewport
  const lookAhead = driving ? 4.2 : 2.8;
  const lookX = target.x - Math.sin(yaw) * lookAhead + rightX * 0.5;
  const lookZ = target.z - Math.cos(yaw) * lookAhead + rightZ * 0.5;

  return {
    position: { x: camX, y: camY, z: camZ },
    lookAt: { x: lookX, y: focusHeight, z: lookZ },
  };
}

/** The grand hall's sign board and a side building's, in metres: width, height, and the height of its middle. */
export const GRAND_SIGN = { width: 12, height: 2.9, y: 6.2 } as const;
export const SIDE_SIGN = { width: 7.4, height: 1.8, y: 4.6 } as const;

/** Where a building's sign hangs, in metres: the middle of its front at ground level, the sign's middle height and its width. */
export interface SignFrame { x: number; z: number; y: number; width: number }

/** The sign on a landmark's front: centred on the face it turns to the plaza, as worldBuilders hangs it. */
export function signFrame(landmark: LandmarkLayout): SignFrame {
  const outX = -Math.sin(landmark.facing);
  const outZ = -Math.cos(landmark.facing);
  const { rect } = landmark;
  const sideways = Math.abs(outX) > 0.5;
  const reach = sideways ? (rect.w * WORLD_SCALE) / 2 : (rect.h * WORLD_SCALE) / 2;
  const along = (sideways ? rect.h : rect.w) * WORLD_SCALE;
  return {
    x: (rect.x + rect.w / 2) * WORLD_SCALE + outX * reach,
    z: (rect.y + rect.h / 2) * WORLD_SCALE + outZ * reach,
    y: landmark.grand ? GRAND_SIGN.y : SIDE_SIGN.y,
    width: landmark.grand ? GRAND_SIGN.width : Math.min(SIDE_SIGN.width, along - 0.4),
  };
}

/** The view a stop's camera frames: vertical field of view in degrees, width over height, and the share of the width
 * the stop card leaves open (1 when no card covers the town). */
export interface StopLens { fov: number; aspect: number; free: number }

/** The stop camera stands at least this far from the building, so the stop's ring and the citizen on it stay in view (m). */
export const STOP_CAM_MIN_BACK = 13;
/** How much wider than the sign and the stop together the open view is, for a margin each side. */
const STOP_FRAME_MARGIN = 1.2;
/** Half the room kept round the citizen at the stop, along the building's front (m). */
const STOP_STANDING_ROOM = 1.6;

/**
 * The camera while a stop's card is open: square in front of the stop's building, centred between its sign and the
 * stop, and far enough back that both fit, with a margin, in the part of the view the card leaves open. It looks just
 * under the sign, so the front, the sign and the stop's ring all stay in frame. It never stands behind one of the
 * town's `walls` (buildings, houses, trees, ponds) nor outside the town, so nothing comes between it and the building;
 * it looks past the plaza's slim `props` (bunting poles, planters, palms) but never stands inside one. `yaw` is the
 * heading that faces the building.
 */
export function computeStopCamera(
  sign: SignFrame,
  stop: Vec2,
  yaw: number,
  lens: StopLens,
  walls: readonly ColliderBox[] = [],
  bounds?: WorldBounds,
  props: readonly ColliderBox[] = [],
): CameraPose {
  const outX = Math.sin(yaw);
  const outZ = Math.cos(yaw);
  // Along the front, the stop sits this far to the right of the sign's middle (right of the view facing the building).
  const offset = (stop.x - sign.x) * Math.cos(yaw) - (stop.z - sign.z) * Math.sin(yaw);
  const left = Math.min(-sign.width / 2, offset - STOP_STANDING_ROOM);
  const right = Math.max(sign.width / 2, offset + STOP_STANDING_ROOM);
  const middle = (left + right) / 2;
  const centre = { x: sign.x + Math.cos(yaw) * middle, z: sign.z - Math.sin(yaw) * middle };
  const halfView = Math.tan((lens.fov * Math.PI) / 360) * lens.aspect * clamp(lens.free, 0.25, 1);
  const fit = ((right - left) * STOP_FRAME_MARGIN) / (2 * halfView);
  let back = Math.min(Math.max(fit, STOP_CAM_MIN_BACK), roomInFront(centre, outX, outZ, walls, bounds));
  while (back > 2 && near(centre.x + outX * back, centre.z + outZ * back, props)) back -= 0.5;
  return {
    position: { x: centre.x + outX * back, y: sign.y, z: centre.z + outZ * back },
    lookAt: { x: centre.x, y: sign.y * 0.55, z: centre.z },
  };
}

/** Says whether a point stands inside, or within a hand's width of, any of the boxes. */
function near(x: number, z: number, boxes: readonly ColliderBox[]): boolean {
  const clearance = 0.6;
  return boxes.some((box) => x > box.minX - clearance && x < box.maxX + clearance && z > box.minZ - clearance && z < box.maxZ + clearance);
}

/** How far out from a building's front, along (outX, outZ), the way stays clear of every wall and inside the town (m). */
function roomInFront(from: Vec2, outX: number, outZ: number, walls: readonly ColliderBox[], bounds?: WorldBounds): number {
  const step = 0.5;
  const blocked = (x: number, z: number) =>
    (bounds !== undefined && (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ)) || near(x, z, walls);
  // Start clear of the building's own front, then walk out until something stands in the way.
  let distance = 1.5;
  while (distance < 80 && !blocked(from.x + outX * (distance + step), from.z + outZ * (distance + step))) distance += step;
  return distance;
}

/**
 * Computes a crisp first-person camera pose:
 *   - On foot: citizen eye level (y = 1.65 m) looking forward along yaw/pitch
 *   - Driving: driver windshield / hood vantage looking forward over the car hood down the avenue
 */
export function computeFirstPersonCamera(
  target: Vec2,
  yaw: number,
  pitch: number,
  driving: boolean,
  carHeading = yaw,
): CameraPose {
  const clampedPitch = clamp(pitch, FP_MIN_PITCH, FP_MAX_PITCH);
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);

  let camX = target.x;
  let camY = FP_EYE_HEIGHT;
  let camZ = target.z;

  if (driving) {
    // Sit cleanly at the front windshield cowl looking over the blue civic hood with zero interior clipping
    camX = target.x - Math.sin(carHeading) * FP_CAR_HOOD_FORWARD;
    camY = FP_CAR_EYE_HEIGHT;
    camZ = target.z - Math.cos(carHeading) * FP_CAR_HOOD_FORWARD;
  }

  const lookDist = 14;
  const horiz = Math.cos(clampedPitch) * lookDist;
  const lookX = camX + fwdX * horiz;
  const lookY = camY - Math.sin(clampedPitch) * lookDist;
  const lookZ = camZ + fwdZ * horiz;

  return {
    position: { x: camX, y: camY, z: camZ },
    lookAt: { x: lookX, y: lookY, z: lookZ },
  };
}

export type InteractTarget =
  | { kind: 'station'; index: number }
  | { kind: 'citizen'; citizenId: string };

/**
 * Selects what pressing E interacts with: the active journey stop if in range, else the nearest townsperson.
 * stationRadius is STATION_RADIUS on foot and CAR_STATION_RADIUS while driving.
 */
export function selectInteractTarget(
  actorPos: Vec2,
  nextStationPos: Vec2 | null,
  nextStationIndex: number,
  citizens: readonly { id: string; x: number; z: number }[],
  stationRadius = STATION_RADIUS,
): InteractTarget | null {
  if (nextStationPos && Math.hypot(actorPos.x - nextStationPos.x, actorPos.z - nextStationPos.z) <= stationRadius) {
    return { kind: 'station', index: nextStationIndex };
  }
  let bestId: string | null = null;
  let bestDist = TALK_RADIUS;
  for (const citizen of citizens) {
    const gap = Math.hypot(actorPos.x - citizen.x, actorPos.z - citizen.z);
    if (gap <= bestDist) {
      bestDist = gap;
      bestId = citizen.id;
    }
  }
  return bestId ? { kind: 'citizen', citizenId: bestId } : null;
}

/** Returns true when the on-foot player is within range to board the civic car with F. */
export function isNearCar(playerPos: Vec2, carPos: Vec2): boolean {
  return Math.hypot(playerPos.x - carPos.x, playerPos.z - carPos.z) <= CAR_INTERACT_RADIUS;
}

/** Returns true only when the player walks right up beside the car door to reveal the floating Drive car prompt. */
export function isNearCarDoor(playerPos: Vec2, carPos: Vec2): boolean {
  return Math.hypot(playerPos.x - carPos.x, playerPos.z - carPos.z) <= CAR_PROMPT_RADIUS;
}

/**
 * Computes a calm, elevated sunlit fly-over camera circling the civic plaza before a citizen is selected.
 * When reducedMotion is true, holds the hero establishing angle still without orbital drift.
 */
export function computeOverviewCamera(center: Vec2, elapsedSec: number, reducedMotion = false): CameraPose {
  const angle = -0.32 + (reducedMotion ? 0 : Math.sin(elapsedSec * 0.16) * 0.42);
  const radius = 27.5;
  const height = 19.2;
  return {
    position: {
      x: center.x + Math.sin(angle) * radius,
      y: height,
      z: center.z + Math.cos(angle) * radius,
    },
    lookAt: {
      x: center.x,
      y: 2.2,
      z: center.z - 3.5,
    },
  };
}

/**
 * Computes a crisp front-facing showcase camera looking at a changed policy building (its shutter, signboard,
 * and waiting queue) for the brief policy-switch pan.
 */
export function computeShowcaseCamera(sign: SignFrame, facing: number, back = 13.5, height = 4.6): CameraPose {
  const outX = -Math.sin(facing);
  const outZ = -Math.cos(facing);
  return {
    position: {
      x: sign.x + outX * back,
      y: height,
      z: sign.z + outZ * back,
    },
    lookAt: {
      x: sign.x,
      y: Math.min(sign.y * 0.62, 2.7),
      z: sign.z,
    },
  };
}

/** Squared 2D distance from point (px, pz) to line segment (ax, az)-(bx, bz). */
export function pointToSegmentDistSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-8) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = clamp(((px - ax) * abx + (pz - az) * abz) / lenSq, 0, 1);
  const cx = ax + abx * t;
  const cz = az + abz * t;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}
