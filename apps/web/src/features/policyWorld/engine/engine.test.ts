import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { batchResidents } from './batchTown';
import { ResourceRegistry } from './worldBuilders';
import { sideEffectWorldData } from '../data/sideEffectWorldFixture';
import { skasWorldData } from '../data/skasWorldFixture';
import type { WorldCitizen } from '../types';
import { journeyOf, walkLength } from './journey';
import { buildLayout, stopStations } from './layout';
import { changedStopInfo, stepDiffBadge, stopPlan } from './stops';
import { npcVisual, residentVisual } from './npcVisual';
import {
  buildColliders,
  CAM_MAX_PITCH,
  CAR_BODY_OFFSETS,
  CAR_BODY_RADIUS,
  clipCameraArm,
  pushClearOfCar,
  type ColliderBox,
  type WorldBounds,
  CAM_MIN_PITCH,
  CAR_INTERACT_RADIUS,
  CAR_MAX_REVERSE,
  CAR_MAX_SPEED,
  CAR_PROMPT_RADIUS,
  CAR_STATION_RADIUS,
  computeChaseCamera,
  computeFirstPersonCamera,
  computeOverviewCamera,
  computeShowcaseCamera,
  findCarExitPosition,
  FP_CAR_EYE_HEIGHT,
  FP_CAR_HOOD_FORWARD,
  FP_EYE_HEIGHT,
  FP_MAX_PITCH,
  FP_MIN_PITCH,
  frameSubsteps,
  isNearCar,
  isNearCarDoor,
  PLAYER_RADIUS,
  pointToSegmentDistSq,
  pxToWorld,
  resolveCircleCollisions,
  selectInteractTarget,
  signFrame,
  SIM_MAX_FRAME,
  SIM_MAX_STEP,
  STATION_RADIUS,
  stepCarMovement,
  stepFootMovement,
  TALK_RADIUS,
  worldBounds,
  worldToPx,
  type CarState,
  type FootState,
} from './physics';

describe('policyWorld 3D engine — journey & npc visuals', () => {
  it('computes walkLength up to and including the first blocked step', () => {
    const citizen: WorldCitizen = {
      ...skasWorldData.citizens[0]!,
      journey: {
        original: {
          outcome: 'blocked',
          benefitRm: 0,
          steps: [
            { label: 'Eligibility', clauseRef: '4', result: 'pass', text: 'Passed' },
            { label: 'Documents', clauseRef: '5', result: 'unclear', text: 'Unclear' },
            { label: 'App activation', clauseRef: '9', result: 'blocked', text: 'No smartphone' },
            { label: 'Payment', clauseRef: '10', result: 'pass', text: 'Never reached' },
          ],
        },
        amended: { outcome: 'eligible', benefitRm: 1100, steps: [] },
      },
    };

    expect(walkLength(journeyOf(citizen, 'original'))).toBe(3);
    // Fallback journey when steps are empty still yields 1 stop
    const fallback = journeyOf(citizen, 'amended');
    expect(fallback.steps).toHaveLength(1);
    expect(walkLength(fallback)).toBe(1);
  });

  it('maps npcVisual to celebrate / distress only under amended version', () => {
    expect(npcVisual('newly_helped', 'original')).toBe('neutral');
    expect(npcVisual('newly_blocked', 'original')).toBe('neutral');
    expect(npcVisual('newly_helped', 'amended')).toBe('celebrate');
    expect(npcVisual('newly_blocked', 'amended')).toBe('distress');
    expect(npcVisual('same_helped', 'amended')).toBe('neutral');
  });
});

describe('policyWorld 3D engine — Malaysian civic town layout', () => {
  it('builds a deterministic town with one civic building per kind of check, and stops 1 to 7 at those buildings', () => {
    const layoutA = buildLayout(skasWorldData);
    const layoutB = buildLayout(skasWorldData);
    expect(layoutA).toEqual(layoutB);
    // SKAS checks household income first, then the recipient lists, the S Pay account, the app and the acknowledgement
    expect(layoutA.landmarks.map((l) => l.kind)).toEqual(['assessment', 'registry', 'payment', 'service', 'aidOffice']);
    expect(layoutA.landmarks.map((l) => l.grand)).toEqual([true, false, false, false, false]);

    const plan = stopPlan(skasWorldData);
    const azlan = skasWorldData.citizens[0]!;
    const steps = journeyOf(azlan, 'original').steps;
    // The two recipient-list checks, and acknowledging with its deadline, are one stop each (data/journeySteps.ts)
    expect(steps).toHaveLength(5);
    const stops = stopStations(layoutA, steps.map((step) => plan.kindOf(step)));
    expect(stops.map((stop) => stop.kind)).toEqual(['assessment', 'registry', 'payment', 'service', 'aidOffice']);
    // Stop 1 is the grand hall's main counter; the recipient list check stands at the registry counter
    expect(stops[0]!.point).toEqual(layoutA.landmarks[0]!.station);
    expect(stops[1]!.point).toEqual(layoutA.landmarks[1]!.counters[0]);
    // All 5 stops are distinct points inside the world
    const keys = new Set(stops.map(({ point: p }) => `${Math.round(p.x)},${Math.round(p.y)}`));
    expect(keys.size).toBe(5);
  });

  it('spawns player facing straight north toward Stop 1 at the grand hall with clear sightline, neighbour at curb, and car nearby', () => {
    const layout = buildLayout(skasWorldData);
    const colliders = buildColliders(layout);
    const bounds = worldBounds(layout);

    const spawn = pxToWorld(layout.spawn);
    const stop1 = pxToWorld(layout.landmarks[0]!.station);
    const neighbour = pxToWorld(layout.featuredNeighbourPos);
    const car = pxToWorld(layout.carSpawn);

    // Stop 1 is directly due north (-Z) of spawn with matching X
    expect(stop1.x).toBeCloseTo(spawn.x, 3);
    expect(stop1.z).toBeLessThan(spawn.z);

    // Straight north walk from spawn to Stop 1 has zero obstacle collisions
    let foot: FootState = { x: spawn.x, z: spawn.z, heading: 0, speed: 0, walkCycle: 0 };
    for (let step = 0; step < 60; step += 1) {
      foot = stepFootMovement(foot, { forward: 1, right: 0 }, 0, 0.05, colliders, bounds);
    }
    expect(foot.x).toBeCloseTo(spawn.x, 1);
    expect(foot.z).toBeLessThanOrEqual(stop1.z + 1.0);

    // Neighbour stands within immediate talk radius and inside initial first-person FOV (< 32° off-center)
    const neighbourDist = Math.hypot(neighbour.x - spawn.x, neighbour.z - spawn.z);
    expect(neighbourDist).toBeLessThan(TALK_RADIUS);
    const neighbourAngleDeg = (Math.atan2(Math.abs(neighbour.x - spawn.x), spawn.z - neighbour.z) * 180) / Math.PI;
    expect(neighbourAngleDeg).toBeLessThan(32);

    // Civic car is parked cleanly within enter radius and inside initial first-person FOV (< 32° off-center)
    const carDist = Math.hypot(car.x - spawn.x, car.z - spawn.z);
    expect(carDist).toBeLessThan(CAR_INTERACT_RADIUS);
    expect(car.x).toBeGreaterThan(spawn.x);
    expect(isNearCar(spawn, car)).toBe(true);
    const carAngleDeg = (Math.atan2(Math.abs(car.x - spawn.x), spawn.z - car.z) * 180) / Math.PI;
    expect(carAngleDeg).toBeLessThan(32);
  });
});

describe('policyWorld 3D engine — physics, car kinematics & chase camera', () => {
  it('blocks player and car against building colliders and world bounds', () => {
    const layout = buildLayout(skasWorldData);
    const colliders = buildColliders(layout);
    const bounds = worldBounds(layout);

    // Coordinate round-trip
    const px = worldToPx(pxToWorld(layout.spawn));
    expect(px.x).toBeCloseTo(layout.spawn.x, 4);
    expect(px.y).toBeCloseTo(layout.spawn.y, 4);

    // Attempt to place inside the aid office building -> pushed outside
    const aidCenter = pxToWorld({
      x: layout.aidOffice.rect.x + layout.aidOffice.rect.w / 2,
      y: layout.aidOffice.rect.y + layout.aidOffice.rect.h / 2,
    });
    const pushed = resolveCircleCollisions(aidCenter.x, aidCenter.z, PLAYER_RADIUS, colliders, bounds);
    expect(pushed.collided).toBe(true);

    // Out-of-bounds clamped cleanly
    const clamped = resolveCircleCollisions(-50, -50, PLAYER_RADIUS, colliders, bounds);
    expect(clamped.collided).toBe(true);
    expect(clamped.x).toBeGreaterThanOrEqual(bounds.minX + PLAYER_RADIUS);
    expect(clamped.z).toBeGreaterThanOrEqual(bounds.minZ + PLAYER_RADIUS);
  });

  it('accelerates, steers, spins wheels, reverses, coasts with drag, and finds a safe car exit spot', () => {
    const layout = buildLayout(skasWorldData);
    const colliders = buildColliders(layout);
    const bounds = worldBounds(layout);
    const start = pxToWorld(layout.carSpawn);

    let car: CarState = { x: start.x, z: start.z, heading: 0, speed: 0, steerAngle: 0, wheelSpin: 0 };

    // Accelerate straight north
    for (let i = 0; i < 12; i += 1) {
      car = stepCarMovement(car, { throttle: 1, steer: 0 }, 0.05, colliders, bounds);
    }
    expect(car.speed).toBeGreaterThan(5);
    expect(car.speed).toBeLessThanOrEqual(CAR_MAX_SPEED);
    expect(car.z).toBeLessThan(start.z);
    expect(car.wheelSpin).toBeGreaterThan(0);

    // Steer left while moving
    const headingBefore = car.heading;
    for (let i = 0; i < 6; i += 1) {
      car = stepCarMovement(car, { throttle: 1, steer: 1 }, 0.05, colliders, bounds);
    }
    expect(car.heading).toBeGreaterThan(headingBefore);
    expect(car.steerAngle).toBeGreaterThan(0);

    // Natural drag coasts speed down when no throttle is pressed
    const speedBeforeCoast = car.speed;
    for (let i = 0; i < 10; i += 1) {
      car = stepCarMovement(car, { throttle: 0, steer: 0 }, 0.05, colliders, bounds);
    }
    expect(car.speed).toBeLessThan(speedBeforeCoast);

    // Reverse is clamped at CAR_MAX_REVERSE
    let revCar: CarState = { x: start.x, z: start.z, heading: 0, speed: 0, steerAngle: 0, wheelSpin: 0 };
    for (let i = 0; i < 40; i += 1) {
      revCar = stepCarMovement(revCar, { throttle: -1, steer: 0 }, 0.05, colliders, bounds);
    }
    expect(revCar.speed).toBeGreaterThanOrEqual(CAR_MAX_REVERSE);
    expect(revCar.speed).toBeLessThan(0);

    // Safe exit beside driver door is collision-free
    const exitPos = findCarExitPosition(car, colliders, bounds);
    const check = resolveCircleCollisions(exitPos.x, exitPos.z, PLAYER_RADIUS, colliders, bounds);
    expect(check.collided).toBe(false);
  });

  it('clamps chase camera pitch to [15°, 55°], pulls back when driving, and prioritizes stations for E interact', () => {
    const target = { x: 40, z: 60 };
    const walkLow = computeChaseCamera(target, 0, -1, false);
    const walkMin = computeChaseCamera(target, 0, CAM_MIN_PITCH, false);
    expect(walkLow.position.y).toBeCloseTo(walkMin.position.y, 4);

    const walkHigh = computeChaseCamera(target, 0, 2.5, false);
    const walkMax = computeChaseCamera(target, 0, CAM_MAX_PITCH, false);
    expect(walkHigh.position.y).toBeCloseTo(walkMax.position.y, 4);

    const walkPose = computeChaseCamera(target, 0, 0.36, false);
    const drivePose = computeChaseCamera(target, 0, 0.36, true);
    expect(drivePose.position.z - target.z).toBeGreaterThan(walkPose.position.z - target.z);

    // First-person on-foot camera sits at eye height (1.65 m) looking straight north (-Z)
    const fpFoot = computeFirstPersonCamera(target, 0, 0, false);
    expect(fpFoot.position).toEqual({ x: target.x, y: FP_EYE_HEIGHT, z: target.z });
    expect(fpFoot.lookAt.z).toBeLessThan(target.z);

    // First-person driving camera sits cleanly at the windshield cowl looking forward over the car hood
    const fpCar = computeFirstPersonCamera(target, 0, 0, true, 0);
    expect(fpCar.position.y).toBeCloseTo(FP_CAR_EYE_HEIGHT, 4);
    expect(fpCar.position.z).toBeCloseTo(target.z - FP_CAR_HOOD_FORWARD, 4);
    expect(fpCar.lookAt.z).toBeLessThan(fpCar.position.z);

    // First-person pitch clamping
    const fpLow = computeFirstPersonCamera(target, 0, -2, false);
    const fpMin = computeFirstPersonCamera(target, 0, FP_MIN_PITCH, false);
    expect(fpLow.lookAt.y).toBeCloseTo(fpMin.lookAt.y, 4);
    const fpHigh = computeFirstPersonCamera(target, 0, 2, false);
    const fpMax = computeFirstPersonCamera(target, 0, FP_MAX_PITCH, false);
    expect(fpHigh.lookAt.y).toBeCloseTo(fpMax.lookAt.y, 4);

    // Interact prioritizes active journey stop over nearby citizen
    const hitStation = selectInteractTarget(
      { x: 10, z: 10 },
      { x: 11, z: 10 },
      0,
      [{ id: 'CZ-0001', x: 10.5, z: 10 }],
    );
    expect(hitStation).toEqual({ kind: 'station', index: 0 });

    const hitCitizen = selectInteractTarget(
      { x: 10, z: 10 },
      { x: 40, z: 40 },
      0,
      [{ id: 'CZ-0001', x: 11.5, z: 10 }],
    );
    expect(hitCitizen).toEqual({ kind: 'citizen', citizenId: 'CZ-0001' });
  });
});

describe('policyWorld 3D engine — real-time pacing & driving to a stop', () => {
  it('splits slow frames into short substeps so the town keeps real-time pace', () => {
    // A 60 fps frame is one step of its own length
    expect(frameSubsteps(1 / 60)).toEqual({ steps: 1, dt: 1 / 60 });
    // A 15 fps software-rendered frame (66 ms) is two steps that add up to the whole frame, not one clamped 50 ms step
    const slow = frameSubsteps(0.066);
    expect(slow.steps).toBe(2);
    expect(slow.steps * slow.dt).toBeCloseTo(0.066, 6);
    expect(slow.dt).toBeLessThanOrEqual(SIM_MAX_STEP);
    // Exactly one max step stays a single step
    expect(frameSubsteps(SIM_MAX_STEP).steps).toBe(1);
    // A long stall (tab in the background) advances at most SIM_MAX_FRAME
    const stall = frameSubsteps(3);
    expect(stall.steps * stall.dt).toBeCloseTo(SIM_MAX_FRAME, 6);
    expect(stall.dt).toBeLessThanOrEqual(SIM_MAX_STEP);
    // Zero, negative and broken clocks advance nothing
    expect(frameSubsteps(0)).toEqual({ steps: 0, dt: 0 });
    expect(frameSubsteps(-0.2)).toEqual({ steps: 0, dt: 0 });
    expect(frameSubsteps(Number.NaN)).toEqual({ steps: 0, dt: 0 });
  });

  it('drives the same distance whatever the frame rate', () => {
    const layout = buildLayout(skasWorldData);
    const colliders = buildColliders(layout);
    const bounds = worldBounds(layout);
    const start = pxToWorld(layout.carSpawn);
    const drive = (frameSec: number, seconds: number) => {
      let car: CarState = { x: start.x, z: start.z, heading: 0, speed: 0, steerAngle: 0, wheelSpin: 0 };
      const frames = Math.round(seconds / frameSec);
      for (let frame = 0; frame < frames; frame += 1) {
        const { steps, dt } = frameSubsteps(frameSec);
        for (let step = 0; step < steps; step += 1) {
          car = stepCarMovement(car, { throttle: 1, steer: 0 }, dt, colliders, bounds);
        }
      }
      return start.z - car.z;
    };
    // 0.6 s of throttle: 60 fps, 15 fps and 5 fps all cover about the same ground (within 10 %)
    const fast = drive(1 / 60, 0.6);
    expect(drive(1 / 15, 0.6)).toBeGreaterThan(fast * 0.9);
    expect(drive(1 / 5, 0.6)).toBeGreaterThan(fast * 0.9);
  });

  it('reaches Stop 1 from a car parked against the grand hall, and again on foot after stepping out', () => {
    const layout = buildLayout(skasWorldData);
    const colliders = buildColliders(layout);
    const bounds = worldBounds(layout);
    const start = pxToWorld(layout.carSpawn);
    const stop1 = pxToWorld(layout.landmarks[0]!.station);
    expect(CAR_STATION_RADIUS).toBeGreaterThan(STATION_RADIUS);

    // Hold W from the car's parking spot until it rests against the grand hall
    let car: CarState = { x: start.x, z: start.z, heading: 0, speed: 0, steerAngle: 0, wheelSpin: 0 };
    let seenInCar = false;
    for (let i = 0; i < 120; i += 1) {
      car = stepCarMovement(car, { throttle: 1, steer: 0 }, 0.05, colliders, bounds);
      const target = selectInteractTarget(car, stop1, 0, [], CAR_STATION_RADIUS);
      if (target?.kind === 'station') seenInCar = true;
    }
    expect(seenInCar).toBe(true);
    // Parked with its nose against the building (north of the stop), well past the ring, the car still reaches Stop 1
    expect(car.z).toBeLessThan(stop1.z);
    expect(Math.hypot(car.x - stop1.x, car.z - stop1.z)).toBeGreaterThan(3);
    expect(selectInteractTarget(car, stop1, 0, [], CAR_STATION_RADIUS)).toEqual({ kind: 'station', index: 0 });

    // Stepping out beside the driver's door lands within on-foot reach of Stop 1
    const exit = findCarExitPosition({ ...car, speed: 0 }, colliders, bounds);
    expect(selectInteractTarget(exit, stop1, 0, [])).toEqual({ kind: 'station', index: 0 });
  });
});

describe('policyWorld 3D engine — physical policy toggle, all-resident halos, fly-over & car door prompt', () => {
  it('identifies the changed building and per-stop diff badges across SKAS and side-effect fixtures', () => {
    const skasInfo = changedStopInfo(skasWorldData);
    expect(skasInfo).toEqual({
      kind: 'payment',
      clauseRef: '9',
      direction: 'opened',
      newlyHelped: 2,
      newlyBlocked: 0,
    });

    const sideEffectInfo = changedStopInfo(sideEffectWorldData);
    expect(sideEffectInfo?.kind).toBe('aidOffice');
    expect(sideEffectInfo?.clauseRef).toBe('10');

    expect(changedStopInfo({ ...skasWorldData, hasAmendment: false })).toBeNull();

    // Haziq's stop 3 (index 2, clause 9) flips from amber "?" under original to emerald "✓" under amended
    const plan = stopPlan(skasWorldData);
    const haziq = skasWorldData.citizens.find((c) => c.displayName === 'Haziq bin Salleh')!;
    expect(stepDiffBadge(haziq, 'original', 0, plan)).toBeNull();
    expect(stepDiffBadge(haziq, 'original', 2, plan)).toBe('original-unclear');
    expect(stepDiffBadge(haziq, 'amended', 2, plan)).toBe('amended-open');
  });

  it('gives every resident a live outcome halo under BOTH original and amended versions', () => {
    const haziqOrig = residentVisual({ original: 'unclear', amended: 'eligible' }, 'newly_helped', 'original');
    expect(haziqOrig).toEqual({
      reaction: 'neutral',
      halo: 'unclear',
      pulsing: true,
      sparkles: false,
      alert: false,
    });

    const haziqAmend = residentVisual({ original: 'unclear', amended: 'eligible' }, 'newly_helped', 'amended');
    expect(haziqAmend).toEqual({
      reaction: 'celebrate',
      halo: 'eligible',
      pulsing: true,
      sparkles: true,
      alert: false,
    });

    const blockedAmend = residentVisual({ original: 'eligible', amended: 'blocked' }, 'newly_blocked', 'amended');
    expect(blockedAmend).toEqual({
      reaction: 'distress',
      halo: 'blocked',
      pulsing: true,
      sparkles: false,
      alert: true,
    });
  });

  it('hides the Drive car prompt at spawn while keeping the car drivable beside its door', () => {
    const layout = buildLayout(skasWorldData);
    const spawn = pxToWorld(layout.spawn);
    const car = pxToWorld(layout.carSpawn);

    expect(CAR_PROMPT_RADIUS).toBeLessThan(CAR_INTERACT_RADIUS);
    expect(isNearCar(spawn, car)).toBe(true);
    expect(isNearCarDoor(spawn, car)).toBe(false);
    expect(isNearCarDoor({ x: car.x - 1.5, z: car.z }, car)).toBe(true);
  });

  it('computes an elevated establishing fly-over camera, a front showcase camera, and sightline tree distances', () => {
    const center = { x: 40, z: 32 };
    const t0 = computeOverviewCamera(center, 0, false);
    const t3 = computeOverviewCamera(center, 3.0, false);
    expect(t0.position.y).toBeGreaterThan(15);
    expect(t3.position.x).not.toBeCloseTo(t0.position.x, 2);

    // Reduced motion keeps the hero establishing angle steady
    const rm0 = computeOverviewCamera(center, 0, true);
    const rm3 = computeOverviewCamera(center, 3.0, true);
    expect(rm3).toEqual(rm0);

    // Showcase camera stands cleanly in front of the changed Payment counter
    const layout = buildLayout(skasWorldData);
    const payment = layout.landmarks.find((l) => l.kind === 'payment')!;
    const sign = signFrame(payment);
    const showcase = computeShowcaseCamera(sign, payment.facing);
    expect(showcase.position.y).toBeGreaterThan(3);
    expect(Math.hypot(showcase.position.x - sign.x, showcase.position.z - sign.z)).toBeGreaterThan(10);

    // Sightline distance helper identifies a tree directly on the camera-to-sign ray
    expect(pointToSegmentDistSq(5, 0, 0, 0, 10, 0)).toBeCloseTo(0, 6);
    expect(pointToSegmentDistSq(5, 4, 0, 0, 10, 0)).toBeCloseTo(16, 6);
  });
});

describe('policyWorld 3D engine — car body, walls, townsfolk and the camera arm', () => {
  const wall: ColliderBox = { minX: 10, maxX: 30, minZ: -2, maxZ: 0 };
  const open: WorldBounds = { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };

  it('keeps the whole car body, nose included, out of a wall it drives into', () => {
    let car: CarState = { x: 20, z: 12, heading: 0, speed: 0, steerAngle: 0, wheelSpin: 0 };
    for (let i = 0; i < 80; i += 1) car = stepCarMovement(car, { throttle: 1, steer: 0 }, 0.05, [wall], open);
    // Heading 0 drives north (-Z); the nose sits 1.25 + CAR_BODY_RADIUS ahead of the centre and must not pass maxZ.
    expect(car.z - (CAR_BODY_OFFSETS[2] + CAR_BODY_RADIUS)).toBeGreaterThanOrEqual(wall.maxZ - 1e-6);
  });

  it('slides along a wall it meets at an angle instead of sticking to it', () => {
    // Heading 45 degrees north-east into the wall's south face.
    let car: CarState = { x: 14, z: 6, heading: -Math.PI / 4, speed: 10, steerAngle: 0, wheelSpin: 0 };
    for (let i = 0; i < 30; i += 1) car = stepCarMovement(car, { throttle: 1, steer: 0 }, 0.05, [wall], open);
    expect(car.x).toBeGreaterThan(24);
    expect(car.speed).toBeGreaterThan(3);
  });

  it('can always steer off a wall it is stopped against while the throttle is held', () => {
    let car: CarState = { x: 20, z: 2.4, heading: 0, speed: 0, steerAngle: 0, wheelSpin: 0 };
    const before = car.heading;
    for (let i = 0; i < 20; i += 1) car = stepCarMovement(car, { throttle: 1, steer: 1 }, 0.05, [wall], open);
    expect(Math.abs(car.heading - before)).toBeGreaterThan(0.3);
  });

  it('moves anyone standing inside the car out to its side, and leaves people clear of it alone', () => {
    const car = { x: 0, z: 0, heading: 0 };
    const out = pushClearOfCar({ x: 0.3, z: -1 }, car);
    expect(out).not.toBeNull();
    expect(Math.abs(out!.x)).toBeCloseTo(CAR_BODY_RADIUS + 0.4, 5);
    expect(pushClearOfCar({ x: 3, z: 0 }, car)).toBeNull();
  });

  it('pulls the chase camera in short of a wall behind the officer', () => {
    const focus = { x: 20, y: 1.75, z: 4 };
    const wanted = { x: 20, y: 4.5, z: -4 };
    const pose = clipCameraArm(focus, wanted, [wall]);
    expect(pose.z).toBeGreaterThan(wall.maxZ);
    expect(pose.y).toBeLessThanOrEqual(wanted.y);
    expect(clipCameraArm(focus, { x: 20, y: 4.5, z: 10 }, [wall])).toEqual({ x: 20, y: 4.5, z: 10 });
  });
});

describe('policyWorld 3D engine — residents a policy switch newly blocks', () => {
  it('draws dimmed residents greyed out and everyone else in their own colours', () => {
    const scene = new THREE.Scene();
    const reg = new ResourceRegistry();
    const make = () => {
      const root = new THREE.Group();
      root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xff2200 })));
      return root;
    };
    const kept = make();
    const blocked = make();
    // Both residents share one geometry per part only when built from shared assets; here each has its own batch.
    const sync = batchResidents(scene, [kept, blocked], reg);
    sync(new Set([blocked]));
    const batches = scene.children.filter((child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh);
    const colour = (batch: THREE.InstancedMesh) => { const c = new THREE.Color(); batch.getColorAt(0, c); return c; };
    const [first, second] = batches.map(colour);
    expect(first!.getHex()).toBe(0xff2200);
    expect(second!.r).toBeLessThan(first!.r);
    expect(second!.g).toBeGreaterThan(first!.g);
    reg.dispose();
  });
});
