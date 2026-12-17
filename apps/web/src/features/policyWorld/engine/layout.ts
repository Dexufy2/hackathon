import type { WorldCitizen, WorldData } from '../types';
import { hashString, seededRandom, shuffled } from './rng';
import { stopPlan, type StopKind } from './stops';

// The town plan, computed deterministically from the project's districts, citizens and journeys before Three.js mounts.
// Pure math (no Three.js, no DOM), so it is unit-tested fast in Vitest and shared by the 3D builder and minimap.
//
// Units: tile grids are in tiles; every rect and point is in 2D plan pixels (TILE = 32 px = 4.0 m in 3D world space).
// The town has exactly the blocks it needs: the civic plaza and one block per district, laid out as a strip or a near
// square with no grass-only filler. A slot the grid leaves over becomes more homes for the most crowded district.
//
// The civic plaza raises one building for each kind of check the policy's journeys make (engine/stops.ts): the
// building most walks start at stands at the head of the plaza, straight ahead of the spawn point, and the others
// line its east and west sides in the order walks reach them. Each building has counters along its front, and every
// journey stop stands at one of them, so a stop is always at the building that does that check.

export const TILE = 32;
export const BLOCK_W = 18;
export const BLOCK_H = 14;
export const ROAD = 3;
/** The house palette styles a district can take; districts cycle through them. */
export const HOUSE_STYLES = 6;

/** Tile indices in the ground plan. */
export const TILES = {
  grass: 0,
  road: 1,
  roadLineH: 2,
  roadLineV: 3,
  pavement: 4,
  parkGrass: 5,
  path: 6,
  water: 7,
  plaza: 8,
} as const;
export type TileIndex = (typeof TILES)[keyof typeof TILES];
export const TILE_COUNT = 9;

export interface Point { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }

/** 'park' is kept for older minimap readers; the town no longer builds grass-only blocks. */
export type BlockKind = 'district' | 'civic' | 'park';
export interface BlockLayout { kind: BlockKind; district: string | null; rect: Rect }
export interface HouseLayout { district: string; rect: Rect; door: Point; yard: Rect; style: number; kampung: boolean }
export interface TreeLayout extends Point { variant: number }
export interface HomeLayout { citizenId: string; district: string; house: number; yard: Rect; start: Point }

export type LandmarkKind = StopKind;
export interface LandmarkLayout {
  kind: LandmarkKind;
  rect: Rect;
  /** The main counter in front of the door, where the first stop of this kind stands. */
  station: Point;
  /** Every counter along the front, the main one first; the n-th stop of this kind in a walk stands at the n-th. */
  counters: Point[];
  /** The way the front faces, as a yaw in radians (0 = north / -Z, Math.PI = south / +Z, Math.PI/2 = west / -X, -Math.PI/2 = east / +X). */
  facing: number;
  /** True for the grand hall at the head of the plaza, straight ahead of the spawn point. */
  grand: boolean;
}

/** One journey stop placed in town: the building it is checked at, where it stands, and the way that building faces. */
export interface StopStation { kind: StopKind; point: Point; facing: number }

export interface WorldLayout {
  /** Size in plan pixels. */
  width: number;
  height: number;
  /** Size in tiles; tiles[row][col] holds a TileIndex. */
  cols: number;
  rows: number;
  tiles: TileIndex[][];
  blocks: BlockLayout[];
  houses: HouseLayout[];
  trees: TreeLayout[];
  ponds: Rect[];
  /** The aid office when the policy has one, else the grand hall: the building the officer's quest points at. */
  aidOffice: { rect: Rect; door: Point; zone: Rect };
  /** One civic building per kind of check the policy's journeys make, the grand hall first. */
  landmarks: LandmarkLayout[];
  /** Streetlamps lining the central civic promenade. */
  lamps: Point[];
  /** Where the player spawns facing straight north (-Z) toward the grand hall, where most walks start. */
  spawn: Point;
  /** Where the featured neighbour stands at the curb beside spawn. */
  featuredNeighbourPos: Point;
  /** Civic plaza stroll slots so townsfolk (including changed citizens) are visible on the central plaza. */
  plazaSlots: Point[];
  /** Where the drivable civic car is parked cleanly by the curb near spawn (angle in 3D heading radians, 0 = north). */
  carSpawn: Point & { angle: number };
  homes: HomeLayout[];
  /** Every district in town, in block order: WorldData.districts first, then any a citizen names that it missed. */
  districts: string[];
}

const SLOT_COLS = 5;
const SLOT_ROWS = 3;
const MIN_HOUSES = 3;
const MAX_HOUSES = SLOT_COLS * SLOT_ROWS;
const PEOPLE_PER_HOUSE = 3;
/** Past this many people per house, a house's people share the whole yard row of their block. */
const CROWDED = 6;
/** How far a further round of stops at one building stands out from its counters, in tiles. */
const ROUND_STEP = 0.9;

/** The districts in town: the listed ones, then any a citizen lives in that the list missed. */
export function townDistricts(world: WorldData): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of [...world.districts, ...world.citizens.map((citizen) => citizen.district)]) {
    if (seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

/**
 * The grid for a number of blocks: the fewest spare slots, then the squarest, never more than three times as wide as
 * tall. Two blocks make a pair, three a strip, four a square, five a 3 × 2 with one slot over.
 */
export function gridFor(blocks: number): { cols: number; rows: number } {
  const count = Math.max(1, blocks);
  let best = { cols: count, rows: 1, spare: Number.POSITIVE_INFINITY };
  for (let rows = 1; rows <= count; rows += 1) {
    const cols = Math.ceil(count / rows);
    if (cols < rows || cols > rows * 3) continue;
    const spare = cols * rows - count;
    if (spare < best.spare || (spare === best.spare && cols - rows < best.cols - best.rows)) best = { cols, rows, spare };
  }
  return { cols: best.cols, rows: best.rows };
}

/** One district block to build: the district, the residents who live in it, and which of the district's blocks it is. */
interface DistrictBlock { district: string; residents: WorldCitizen[]; part: number }

/**
 * The district blocks for `slots` grid slots: one per district, and any slot left over as more homes for the district
 * with the most residents per block, its residents shared between its blocks. Primary blocks come first, so they get
 * the slots nearest the plaza.
 */
function districtBlocks(world: WorldData, districts: string[], slots: number): DistrictBlock[] {
  const groups = districts.map((district) => world.citizens.filter((citizen) => citizen.district === district));
  const parts = groups.map(() => 1);
  for (let spare = slots - districts.length; spare > 0 && groups.length > 0; spare -= 1) {
    let busiest = 0;
    groups.forEach((group, index) => {
      if (group.length / parts[index]! > groups[busiest]!.length / parts[busiest]!) busiest = index;
    });
    parts[busiest]! += 1;
  }
  const blocks: DistrictBlock[] = [];
  const most = Math.max(0, ...parts);
  for (let part = 0; part < most; part += 1) {
    districts.forEach((district, index) => {
      const count = parts[index]!;
      if (part >= count) return;
      blocks.push({ district, part, residents: groups[index]!.filter((_, resident) => resident % count === part) });
    });
  }
  return blocks;
}

/** Builds the whole town plan for one world. The same world always gives the same plan. */
export function buildLayout(world: WorldData): WorldLayout {
  const districts = townDistricts(world);
  const { cols: gridCols, rows: gridRows } = gridFor(districts.length + 1);
  const cols = gridCols * BLOCK_W + (gridCols + 1) * ROAD;
  const rows = gridRows * BLOCK_H + (gridRows + 1) * ROAD;
  const tiles = roadGrid(cols, rows);

  const civic = { c: Math.floor((gridCols - 1) / 2), r: Math.floor((gridRows - 1) / 2) };
  const others: { c: number; r: number }[] = [];
  for (let r = 0; r < gridRows; r += 1) {
    for (let c = 0; c < gridCols; c += 1) if (c !== civic.c || r !== civic.r) others.push({ c, r });
  }
  // Districts nearest the middle first, so the first districts in the list are a short walk from the plaza.
  others.sort((a, b) => distance(a, civic) - distance(b, civic) || a.r - b.r || a.c - b.c);

  const layout: WorldLayout = {
    width: cols * TILE,
    height: rows * TILE,
    cols,
    rows,
    tiles,
    blocks: [],
    houses: [],
    trees: [],
    ponds: [],
    aidOffice: { rect: { x: 0, y: 0, w: 0, h: 0 }, door: { x: 0, y: 0 }, zone: { x: 0, y: 0, w: 0, h: 0 } },
    landmarks: [],
    lamps: [],
    spawn: { x: 0, y: 0 },
    featuredNeighbourPos: { x: 0, y: 0 },
    plazaSlots: [],
    carSpawn: { x: 0, y: 0, angle: 0 },
    homes: [],
    districts,
  };

  addCivicBlock(layout, blockOrigin(civic.c, civic.r), stopPlan(world).kinds);
  const blocks = districtBlocks(world, districts, others.length);
  others.forEach((slot, index) => {
    const block = blocks[index];
    if (block) addDistrictBlock(layout, blockOrigin(slot.c, slot.r), block, index);
  });
  return layout;
}

/** The top-left tile of block (c, r). */
function blockOrigin(c: number, r: number): Point {
  return { x: ROAD + c * (BLOCK_W + ROAD), y: ROAD + r * (BLOCK_H + ROAD) };
}

function distance(a: { c: number; r: number }, b: { c: number; r: number }): number {
  return Math.hypot(a.c - b.c, a.r - b.r);
}

/** A tile rect in pixels. */
function tileRect(x: number, y: number, w: number, h: number): Rect {
  return { x: x * TILE, y: y * TILE, w: w * TILE, h: h * TILE };
}

/** The centre of a tile in pixels. */
function tileCentre(x: number, y: number): Point {
  return { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE };
}

/** A point in pixels from tile coordinates. */
function tilePoint(x: number, y: number): Point {
  return { x: x * TILE, y: y * TILE };
}

/** Starts the map as all road, with a dashed centre line down every road band except at crossings. */
function roadGrid(cols: number, rows: number): TileIndex[][] {
  const inVertical = (x: number) => x % (BLOCK_W + ROAD) < ROAD;
  const inHorizontal = (y: number) => y % (BLOCK_H + ROAD) < ROAD;
  const tiles: TileIndex[][] = [];
  for (let y = 0; y < rows; y += 1) {
    const row: TileIndex[] = [];
    for (let x = 0; x < cols; x += 1) {
      const vertical = inVertical(x);
      const horizontal = inHorizontal(y);
      if (horizontal && !vertical && y % (BLOCK_H + ROAD) === 1) row.push(TILES.roadLineH);
      else if (vertical && !horizontal && x % (BLOCK_W + ROAD) === 1) row.push(TILES.roadLineV);
      else row.push(TILES.road);
    }
    tiles.push(row);
  }
  return tiles;
}

/** Paints a rect of tiles. */
function paint(layout: WorldLayout, x: number, y: number, w: number, h: number, tile: TileIndex) {
  for (let row = y; row < y + h; row += 1) {
    const line = layout.tiles[row];
    if (!line) continue;
    for (let col = x; col < x + w; col += 1) if (col >= 0 && col < line.length) line[col] = tile;
  }
}

/** Paints a block's pavement ring and fills its inside with one tile. */
function paintBlock(layout: WorldLayout, origin: Point, inside: TileIndex) {
  paint(layout, origin.x, origin.y, BLOCK_W, BLOCK_H, TILES.pavement);
  paint(layout, origin.x + 1, origin.y + 1, BLOCK_W - 2, BLOCK_H - 2, inside);
}

/** A building place on the civic plaza, in tiles from the block's corner. */
interface CivicSlot {
  rect: [number, number, number, number];
  counters: [number, number][];
  facing: number;
  /** Ground painted in front of the counters when a building stands here. */
  apron?: [number, number, number, number];
  /** Trees and a pond that fill the place as a small garden when no building needs it. */
  garden: { trees: [number, number][]; pond?: [number, number, number, number] };
}

/** The grand hall at the head of the plaza, straight ahead of the spawn point. */
const HEAD_SLOT: CivicSlot = {
  rect: [5, 1, 8, 4],
  counters: [[9, 6.4], [7.2, 6.3], [10.8, 6.3]],
  facing: Math.PI,
  garden: { trees: [] },
};

/**
 * The plaza's side places, in the order walks reach them after the head: round the east side and back up the west,
 * so a walk circles the plaza. Each front faces the plaza with open paving behind its counters for the camera.
 */
const SIDE_SLOTS: readonly CivicSlot[] = [
  {
    rect: [14.5, 5.8, 2.8, 3.2], counters: [[13.4, 7.4], [13.4, 6.3], [13.4, 8.5]], facing: Math.PI / 2,
    garden: { trees: [[15.2, 6.4], [15.6, 8.6]] },
  },
  {
    rect: [14.5, 10.3, 2.8, 2.6], counters: [[13.4, 11.6], [13.4, 10.6], [13.4, 12.6]], facing: Math.PI / 2,
    garden: { trees: [[12.5, 13.0], [16.4, 13.2], [15.6, 11.0]] },
  },
  {
    rect: [0.7, 10.3, 2.8, 2.6], counters: [[4.6, 11.6], [4.6, 10.6], [4.6, 12.6]], facing: -Math.PI / 2,
    apron: [3, 10, 4, 3],
    garden: { trees: [[5.2, 11.8], [1.6, 10.2]], pond: [1, 11, 3, 2] },
  },
  {
    rect: [0.7, 5.8, 2.8, 3.2], counters: [[4.6, 7.4], [4.6, 6.3], [4.6, 8.5]], facing: -Math.PI / 2,
    garden: { trees: [[1.6, 6.2], [2.2, 8.6]] },
  },
];

/** How many civic buildings the plaza can hold: the grand hall and its side places. */
export const CIVIC_SLOTS = 1 + SIDE_SLOTS.length;

/**
 * The civic block: the grand hall (the building most walks start at) at the head of the plaza and the other buildings
 * the policy needs round its sides, joined by a wide sunny central boulevard with a clear sightline from spawn straight
 * to the hall. Side places no building needs stay small gardens.
 */
function addCivicBlock(layout: WorldLayout, origin: Point, kinds: readonly StopKind[]) {
  const { x: bx, y: by } = origin;
  paintBlock(layout, origin, TILES.parkGrass);

  // Grand central plaza & boulevard leading straight from the southern avenue to the grand hall
  paint(layout, bx + 4, by + 5, 10, 4, TILES.plaza);
  paint(layout, bx + 7, by + 9, 4, 5, TILES.plaza);
  // Side walkways to the east and west buildings
  paint(layout, bx + 3, by + 7, 12, 2, TILES.plaza);
  paint(layout, bx + 11, by + 10, 4, 3, TILES.path);
  paint(layout, bx + 3, by + 10, 4, 1, TILES.path);

  const [headKind = 'aidOffice', ...sideKinds] = kinds;
  const place = (slot: CivicSlot, kind: StopKind, grand: boolean) => {
    const [x, y, w, h] = slot.rect;
    const counters = slot.counters.map(([cx, cy]) => tilePoint(bx + cx, by + cy));
    layout.landmarks.push({ kind, rect: tileRect(bx + x, by + y, w, h), station: { ...counters[0]! }, counters, facing: slot.facing, grand });
    if (slot.apron) paint(layout, bx + slot.apron[0], by + slot.apron[1], slot.apron[2], slot.apron[3], TILES.path);
  };
  place(HEAD_SLOT, headKind, true);
  SIDE_SLOTS.forEach((slot, index) => {
    const kind = sideKinds[index];
    if (kind) {
      place(slot, kind, false);
      return;
    }
    slot.garden.trees.forEach(([tx, ty], tree) => layout.trees.push({ ...tileCentre(bx + tx, by + ty), variant: (index + tree) % 2 }));
    if (slot.garden.pond) {
      const [px, py, pw, ph] = slot.garden.pond;
      paint(layout, bx + px, by + py, pw, ph, TILES.water);
      layout.ponds.push(tileRect(bx + px, by + py, pw, ph));
    }
  });

  const office = layout.landmarks.find((landmark) => landmark.kind === 'aidOffice') ?? layout.landmarks[0]!;
  const door = frontDoor(office);
  layout.aidOffice = { rect: office.rect, door, zone: { x: door.x - 1.5 * TILE, y: door.y - 4, w: 3 * TILE, h: 1.5 * TILE } };

  // Player spawns on the central civic avenue facing straight North (-Z) toward the grand hall (24.8m straight ahead)
  layout.spawn = { x: (bx + 9.0) * TILE, y: (by + 12.6) * TILE };
  // Featured neighbour stands calmly on the left curb ahead-left (~3.76m away, 25° left — squarely inside first-person FOV)
  layout.featuredNeighbourPos = { x: (bx + 8.6) * TILE, y: (by + 11.75) * TILE };
  // Drivable civic car parked cleanly at the right curb ahead-right (~5.64m away, 27.5° right — inside first-person FOV, clear of straight walk)
  layout.carSpawn = { x: (bx + 9.65) * TILE, y: (by + 11.35) * TILE, angle: 0 };

  // Stroll spots on the central plaza so changed townsfolk celebrate / alert visibly on T toggle
  layout.plazaSlots = [
    { x: (bx + 6.6) * TILE, y: (by + 8.8) * TILE },
    { x: (bx + 11.4) * TILE, y: (by + 8.8) * TILE },
    { x: (bx + 6.2) * TILE, y: (by + 6.8) * TILE },
    { x: (bx + 11.8) * TILE, y: (by + 6.8) * TILE },
    { x: (bx + 5.8) * TILE, y: (by + 10.4) * TILE },
  ];

  // Warm streetlamps framing the boulevard, clear of every counter's view of its building
  layout.lamps = [
    { x: (bx + 6.6) * TILE, y: (by + 10.2) * TILE },
    { x: (bx + 11.4) * TILE, y: (by + 10.2) * TILE },
    { x: (bx + 6.6) * TILE, y: (by + 12.6) * TILE },
    { x: (bx + 11.4) * TILE, y: (by + 12.6) * TILE },
  ];

  layout.blocks.push({ kind: 'civic', district: null, rect: tileRect(bx, by, BLOCK_W, BLOCK_H) });

  // Tropical rain trees & palms in the plaza's top corners (leaving the central avenue wide open)
  const treeTiles: [number, number][] = [[2, 2], [2, 4.5], [15.5, 2], [15.5, 4.5]];
  treeTiles.forEach(([tx, ty], index) => layout.trees.push({ ...tileCentre(bx + tx, by + ty), variant: index % 2 }));
}

/** The middle of a building's front, where its door is. */
function frontDoor(building: LandmarkLayout): Point {
  const { rect, facing } = building;
  const out = outward(facing);
  return {
    x: rect.x + rect.w / 2 + (out.x * rect.w) / 2,
    y: rect.y + rect.h / 2 + (out.y * rect.h) / 2,
  };
}

/** The plan direction a front faces: (0, 1) for south, (-1, 0) for west, (1, 0) for east, (0, -1) for north. */
function outward(facing: number): Point {
  return { x: Math.round(-Math.sin(facing) * 1e6) / 1e6, y: Math.round(-Math.cos(facing) * 1e6) / 1e6 };
}

/** One district's block: Malaysian shophouses & kampung houses (one per three residents, 3 to 15), trees, and residents. */
function addDistrictBlock(layout: WorldLayout, origin: Point, block: DistrictBlock, index: number) {
  const { x: bx, y: by } = origin;
  const { district, residents, part } = block;
  paintBlock(layout, origin, TILES.grass);
  layout.blocks.push({ kind: 'district', district, rect: tileRect(bx, by, BLOCK_W, BLOCK_H) });

  const houseCount = Math.min(MAX_HOUSES, Math.max(MIN_HOUSES, Math.ceil(residents.length / PEOPLE_PER_HOUSE)));
  const crowded = residents.length / houseCount > CROWDED;
  const random = seededRandom(hashString(part === 0 ? `district:${district}` : `district:${district}:${part}`));
  const slots: { i: number; j: number }[] = [];
  for (let j = 0; j < SLOT_ROWS; j += 1) for (let i = 0; i < SLOT_COLS; i += 1) slots.push({ i, j });
  const order = shuffled(slots, random);
  const style = index % HOUSE_STYLES;
  const firstHouse = layout.houses.length;

  order.forEach(({ i, j }, slotIndex) => {
    const hx = bx + 2 + i * 3;
    const hy = by + 1 + j * 4;
    if (slotIndex >= houseCount) {
      if (random() < 0.6) layout.trees.push({ ...tileCentre(hx + 0.5, hy + 0.5), variant: Math.floor(random() * 2) });
      return;
    }
    paint(layout, hx, hy + 2, 2, 1, TILES.path);
    const yard = crowded
      ? { x: (bx + 1.25) * TILE, y: (hy + 2) * TILE + 6, w: (BLOCK_W - 2.5) * TILE, h: 2 * TILE - 12 }
      : { x: (hx - 0.5) * TILE, y: (hy + 2) * TILE + 6, w: 3 * TILE, h: 2 * TILE - 12 };
    const kampung = (slotIndex + index) % 3 === 2;
    layout.houses.push({
      district,
      rect: tileRect(hx, hy, 2, 2),
      door: { x: (hx + 1) * TILE, y: (hy + 2) * TILE },
      yard,
      style: (style + slotIndex) % HOUSE_STYLES,
      kampung,
    });
  });

  residents.forEach((citizen, residentIndex) => {
    const house = firstHouse + (residentIndex % houseCount);
    const home = layout.houses[house];
    if (!home) return;
    const walk = seededRandom(hashString(`home:${citizen.id}`));
    layout.homes.push({
      citizenId: citizen.id,
      district,
      house,
      yard: home.yard,
      start: { x: home.yard.x + walk() * home.yard.w, y: home.yard.y + walk() * home.yard.h },
    });
  });
}

/**
 * Where each stop of a walk stands, given the building kind of each step in order: at that building's counters, the
 * n-th stop of a kind at the building's n-th counter, so the same step stands in the same place under either version.
 * A walk with more stops of one kind than its building has counters stands the next round a step further out front.
 */
export function stopStations(layout: WorldLayout, kinds: readonly StopKind[]): StopStation[] {
  const seen = new Map<StopKind, number>();
  return kinds.flatMap((kind) => {
    const building = layout.landmarks.find((landmark) => landmark.kind === kind) ?? layout.landmarks[0];
    if (!building) return [];
    const nth = seen.get(building.kind) ?? 0;
    seen.set(building.kind, nth + 1);
    const counter = building.counters[nth % building.counters.length] ?? building.station;
    const round = Math.floor(nth / building.counters.length) * ROUND_STEP * TILE;
    const out = outward(building.facing);
    return [{ kind: building.kind, point: { x: counter.x + out.x * round, y: counter.y + out.y * round }, facing: building.facing }];
  });
}
