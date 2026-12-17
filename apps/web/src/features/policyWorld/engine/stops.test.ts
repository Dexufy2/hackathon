import { describe, expect, it } from 'vitest';
import { sideEffectWorldData } from '../data/sideEffectWorldFixture';
import { skasWorldData } from '../data/skasWorldFixture';
import type { JourneyStep, WorldCitizen, WorldData } from '../types';
import { journeyOf } from './journey';
import { BLOCK_H, buildLayout, CIVIC_SLOTS, gridFor, ROAD, stopStations, TILE, TILES, type Point, type Rect, type WorldLayout } from './layout';
import { buildColliders, computeStopCamera, pxToWorld, rectToCollider, signFrame, worldBounds, type ColliderBox, type StopLens, type Vec2 } from './physics';
import { kindByWords, MAX_CIVIC_BUILDINGS, stopPlan, type StopKind } from './stops';

/** A citizen whose two journeys are the given step labels (clause refs after a "|"), all passed. */
function citizen(id: string, district: string, original: string[], amended: string[] = original): WorldCitizen {
  const steps = (labels: string[]): JourneyStep[] => labels.map((entry) => {
    const [label = '', clauseRef] = entry.split('|');
    return { label, clauseRef: clauseRef ?? null, result: 'pass', text: '' };
  });
  return {
    id, displayName: id, age: 40, district, traits: {},
    outcome: { original: 'eligible', amended: 'eligible' },
    reason: { original: null, amended: null },
    change: 'same_helped',
    journey: {
      original: { steps: steps(original), outcome: 'eligible', benefitRm: null },
      amended: { steps: steps(amended), outcome: 'eligible', benefitRm: null },
    },
  };
}

function world(citizens: WorldCitizen[], districts = [...new Set(citizens.map((c) => c.district))]): WorldData {
  const totals = { eligible: citizens.length, blocked: 0, unclear: 0, notCovered: 0 };
  return { projectId: 'p-test', policyTitle: 'Test', hasAmendment: true, citizens, districts, totals: { original: totals, amended: totals } };
}

/** The labels of the owner's live SKAS project (one district, 112 citizens): residence first, then household. */
const LIVE_SKAS = world([
  citizen('A', 'Sarawak',
    ['Who is covered: All recipients — citizen resident in Sarawak|2', 'Who is covered: Household|2', 'Recipient list|2', 'How to acknowledge eligibility|4'],
    ['Who is covered: Everyone: citizen residing in Sarawak|2', 'Who is covered: Household|2', 'Recipient list|2', 'How to acknowledge eligibility|4',
      'Deadline to acknowledge eligibility|5', 'Deadline to utilise SKAS credits|5']),
  citizen('B', 'Sarawak', ['Who is covered: All recipients — citizen resident in Sarawak|2', 'Who is covered: Senior Citizen (Without Spouse)|2']),
]);

/** Every walk in a world: each citizen under each version. */
function walks(data: WorldData): { citizen: WorldCitizen; version: 'original' | 'amended'; steps: JourneyStep[] }[] {
  return data.citizens.flatMap((c) => (['original', 'amended'] as const).map((version) => ({ citizen: c, version, steps: journeyOf(c, version).steps })));
}

function inside(point: Point, rect: Rect, margin = 0): boolean {
  return point.x >= rect.x - margin && point.x <= rect.x + rect.w + margin && point.y >= rect.y - margin && point.y <= rect.y + rect.h + margin;
}

function tileAt(layout: WorldLayout, point: Point) {
  return layout.tiles[Math.floor(point.y / TILE)]?.[Math.floor(point.x / TILE)];
}

/** True when the segment from a to b crosses the box. */
function crosses(a: Vec2, b: Vec2, box: ColliderBox): boolean {
  let t0 = 0;
  let t1 = 1;
  for (const [start, delta, min, max] of [[a.x, b.x - a.x, box.minX, box.maxX], [a.z, b.z - a.z, box.minZ, box.maxZ]] as const) {
    if (Math.abs(delta) < 1e-9) {
      if (start <= min || start >= max) return false;
      continue;
    }
    const near = (min - start) / delta;
    const far = (max - start) / delta;
    t0 = Math.max(t0, Math.min(near, far));
    t1 = Math.min(t1, Math.max(near, far));
    if (t0 >= t1) return false;
  }
  return true;
}

describe('policyWorld stops — each step is checked at the building that does that check', () => {
  it.each<[string, StopKind | null]>([
    ['Who is covered: Category 1 Household – married', 'assessment'],
    ['Who is covered: Household', 'assessment'],
    ['Who is covered: Senior Citizen (Without Spouse)', 'assessment'],
    ['Assumed to qualify', 'assessment'],
    ['Who is covered: All recipients — citizen resident in Sarawak', 'registry'],
    ['Who is covered: Everyone: citizen residing in Sarawak', 'registry'],
    ['Recipient list', 'registry'],
    ['How to register', 'registry'],
    ['How to acknowledge eligibility', 'aidOffice'],
    ['Deadline to acknowledge eligibility', 'aidOffice'],
    ['Apply for aid', 'aidOffice'],
    ['How to activate S Pay Global account', 'payment'],
    ['How to install S Pay Global app', 'service'],
    ['Deadline to utilise SKAS credits', 'market'],
    ['Verification', 'documents'],
    ['How to submit MyKad copy', 'documents'],
    ['Deadline for verification', 'documents'],
    ['How to activate', null],
  ])('reads "%s" as %s', (label, kind) => {
    expect(kindByWords(label)).toBe(kind);
  });

  it('sends a step its words do not place to where its clause goes, and keeps the whole plan to the plaza', () => {
    const plan = stopPlan(skasWorldData);
    expect(plan.head).toBe('assessment');
    expect(plan.kinds).toEqual(['assessment', 'registry', 'payment', 'service', 'aidOffice']);
    // Amended clause 9 is labelled only "How to activate"; the original names the S Pay Global account
    expect(plan.kindOf({ label: 'How to activate', clauseRef: '9' })).toBe('payment');
    expect(plan.kindOf({ label: 'How to activate', clauseRef: '99' })).toBe('service');
    expect(stopPlan(skasWorldData)).toBe(plan);
    expect(CIVIC_SLOTS).toBe(MAX_CIVIC_BUILDINGS);

    const live = stopPlan(LIVE_SKAS);
    expect(live.head).toBe('registry');
    expect(live.kinds).toEqual(['registry', 'assessment', 'aidOffice', 'market']);
  });

  it('shares the Service centre when a policy needs more buildings than the plaza holds', () => {
    const busy = world([citizen('A', 'Sarawak', [
      'Who is covered: Household|1', 'Recipient list|2', 'How to submit documents|3', 'How to activate bank account|4',
      'How to install the app|5', 'How to acknowledge|6', 'Deadline to utilise credits|7',
    ])]);
    const plan = stopPlan(busy);
    expect(plan.kinds).toHaveLength(MAX_CIVIC_BUILDINGS);
    expect(plan.kinds).toContain('service');
    const layout = buildLayout(busy);
    expect(layout.landmarks.map((l) => l.kind)).toEqual(plan.kinds);
    for (const { steps } of walks(busy)) {
      for (const step of steps) expect(plan.kinds).toContain(plan.kindOf(step));
    }
  });

  it.each([
    ['the SKAS fixture', skasWorldData],
    ['the side-effect fixture', sideEffectWorldData],
    ['the live SKAS labels', LIVE_SKAS],
  ])('stands every stop of both versions of %s at its own building, on paving, never on bare ground', (_, data) => {
    const layout = buildLayout(data);
    const plan = stopPlan(data);
    const colliders = buildColliders(layout);
    for (const { steps } of walks(data)) {
      const stations = stopStations(layout, steps.map((step) => plan.kindOf(step)));
      expect(stations).toHaveLength(steps.length);
      stations.forEach((station, index) => {
        const building = layout.landmarks.find((landmark) => landmark.kind === station.kind);
        expect(building, `step ${index + 1} has a building`).toBeDefined();
        expect(station.kind).toBe(plan.kindOf(steps[index]!));
        // In front of its building: within two tiles of the front, never inside it
        expect(inside(station.point, building!.rect, 2 * TILE)).toBe(true);
        expect(inside(station.point, building!.rect)).toBe(false);
        expect([TILES.plaza, TILES.path]).toContain(tileAt(layout, station.point));
        const at = pxToWorld(station.point);
        for (const box of colliders) expect(at.x > box.minX && at.x < box.maxX && at.z > box.minZ && at.z < box.maxZ).toBe(false);
      });
      // No two stops of one walk share a spot
      expect(new Set(stations.map(({ point }) => `${Math.round(point.x)},${Math.round(point.y)}`)).size).toBe(stations.length);
    }
  });

  it('keeps a stop in the same place when T switches version, for steps both versions reach alike', () => {
    for (const data of [skasWorldData, sideEffectWorldData, LIVE_SKAS]) {
      const layout = buildLayout(data);
      const plan = stopPlan(data);
      for (const c of data.citizens) {
        const original = stopStations(layout, journeyOf(c, 'original').steps.map((step) => plan.kindOf(step)));
        const amended = stopStations(layout, journeyOf(c, 'amended').steps.map((step) => plan.kindOf(step)));
        let same = 0;
        while (same < Math.min(original.length, amended.length) && original[same]!.kind === amended[same]!.kind) {
          expect(amended[same]!.point).toEqual(original[same]!.point);
          same += 1;
        }
      }
    }
    // The SKAS amended walk keeps its first four stops where the original has them, and stops 5 and 6 at the aid office
    const layout = buildLayout(skasWorldData);
    const plan = stopPlan(skasWorldData);
    const azlan = skasWorldData.citizens[0]!;
    const amended = stopStations(layout, journeyOf(azlan, 'amended').steps.map((step) => plan.kindOf(step)));
    expect(amended.map((stop) => stop.kind)).toEqual(['assessment', 'registry', 'registry', 'payment', 'aidOffice', 'aidOffice']);
  });

  // The town at 1440 x 900 is 767 x 722 px; an open card covers the right 416 px of it.
  const CARD_OPEN: StopLens = { fov: 52, aspect: 767 / 722, free: (767 - 416) / 767 };
  const NO_CARD: StopLens = { fov: 52, aspect: 767 / 722, free: 1 };

  it('frames each stop from its open side, with nothing between the camera and the building', () => {
    for (const data of [skasWorldData, sideEffectWorldData, LIVE_SKAS]) {
      const layout = buildLayout(data);
      const colliders = buildColliders(layout);
      const bounds = worldBounds(layout);
      for (const building of layout.landmarks) {
        const own = rectToCollider(building.rect);
        const sign = signFrame(building);
        for (const counter of building.counters) {
          for (const lens of [CARD_OPEN, NO_CARD]) {
            const pose = computeStopCamera(sign, pxToWorld(counter), building.facing + Math.PI, lens, colliders, bounds);
            const eye = { x: pose.position.x, z: pose.position.z };
            expect(eye.x >= bounds.minX && eye.x <= bounds.maxX && eye.z >= bounds.minZ && eye.z <= bounds.maxZ, `${building.kind} camera outside the town`).toBe(true);
            for (const box of colliders) {
              const isOwn = box.minX >= own.minX - 1 && box.maxX <= own.maxX + 1 && box.minZ >= own.minZ - 1 && box.maxZ <= own.maxZ + 1;
              expect(eye.x > box.minX && eye.x < box.maxX && eye.z > box.minZ && eye.z < box.maxZ, `${building.kind} camera inside a wall`).toBe(false);
              if (!isOwn) expect(crosses(eye, sign, box), `${building.kind} camera view blocked`).toBe(false);
            }
          }
        }
      }
    }
  });

  it('keeps the whole sign and the stop beside an open card, never cropped', () => {
    const halfView = Math.tan((CARD_OPEN.fov * Math.PI) / 360) * CARD_OPEN.aspect * CARD_OPEN.free;
    for (const data of [skasWorldData, sideEffectWorldData, LIVE_SKAS]) {
      const layout = buildLayout(data);
      const colliders = buildColliders(layout);
      for (const building of layout.landmarks) {
        const sign = signFrame(building);
        const yaw = building.facing + Math.PI;
        const right = { x: Math.cos(yaw), z: -Math.sin(yaw) };
        const ahead = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
        for (const counter of building.counters) {
          const stop = pxToWorld(counter);
          const pose = computeStopCamera(sign, stop, yaw, CARD_OPEN, colliders, worldBounds(layout));
          const eye = { x: pose.position.x, z: pose.position.z };
          // Where a point on the ground plane falls across the open part of the view: -1 is its left edge, 1 the card's edge.
          const across = (point: Vec2) => {
            const dx = point.x - eye.x;
            const dz = point.z - eye.z;
            return (dx * right.x + dz * right.z) / (dx * ahead.x + dz * ahead.z) / halfView;
          };
          const ends = [-1, 1].map((side) => ({ x: sign.x + right.x * side * sign.width / 2, z: sign.z + right.z * side * sign.width / 2 }));
          for (const point of [...ends, stop]) {
            expect(Math.abs(across(point)), `${building.kind} sign or stop under the card`).toBeLessThanOrEqual(0.95);
          }
        }
      }
    }
  });
});

describe('policyWorld town — no empty blocks', () => {
  it.each([
    [1, { cols: 1, rows: 1 }], [2, { cols: 2, rows: 1 }], [3, { cols: 3, rows: 1 }], [4, { cols: 2, rows: 2 }],
    [5, { cols: 3, rows: 2 }], [7, { cols: 4, rows: 2 }], [9, { cols: 3, rows: 3 }],
  ])('sizes the grid for %i blocks without filler', (blocks, grid) => {
    expect(gridFor(blocks)).toEqual(grid);
  });

  it.each([1, 2, 3, 4, 6, 8])('builds every block with %i district(s) as the plaza or homes, never a grass-only park', (count) => {
    const districts = Array.from({ length: count }, (_, index) => `District ${index + 1}`);
    const citizens = districts.flatMap((district, index) =>
      Array.from({ length: 2 + index * 4 }, (_, n) => citizen(`${district}-${n}`, district, ['Who is covered: Household|4'])));
    const data = world(citizens, districts);
    const layout = buildLayout(data);
    const { cols, rows } = gridFor(count + 1);
    expect(layout.blocks).toHaveLength(cols * rows);
    expect(layout.blocks.filter((block) => block.kind === 'civic')).toHaveLength(1);
    expect(layout.blocks.some((block) => block.kind === 'park')).toBe(false);
    for (const block of layout.blocks.filter((b) => b.kind === 'district')) {
      expect(layout.houses.filter((house) => inside(house.rect, block.rect)).length).toBeGreaterThanOrEqual(3);
    }
    // Every district has a block, and every resident a home
    expect(new Set(layout.blocks.map((block) => block.district).filter(Boolean))).toEqual(new Set(districts));
    expect(layout.homes).toHaveLength(citizens.length);
  });

  it('builds the SKAS fixture as one strip of three blocks and the live one-district SKAS as two, with no park', () => {
    const fixture = buildLayout(skasWorldData);
    expect(fixture.blocks.map((block) => block.kind)).toEqual(['civic', 'district', 'district']);
    expect(fixture.rows).toBe(BLOCK_H + 2 * ROAD);
    const live = buildLayout(LIVE_SKAS);
    expect(live.blocks.map((block) => block.kind)).toEqual(['civic', 'district']);
  });
});
