import type { WorldData } from '../types';
import { hashString, seededRandom, shuffled } from './rng';

// The town plan, computed deterministically from the project's districts and citizens before Three.js mounts.
// Pure math (no Three.js, no DOM), so it is unit-tested fast in Vitest and shared by the 3D builder and minimap.
//
// Units: tile grids are in tiles; every rect and point is in 2D plan pixels (TILE = 32 px = 4.0 m in 3D world space).
// The central block is the Malaysian Civic Plaza featuring the 4 landmarked journey stops:
//   1. Aid Office (Pejabat Bantuan) — north plaza, Signboard blue civic hall with red/white heart emblem
//   2. Documents Counter (Kaunter Dokumen) — east civic records pavilion
//   3. Payment Counter (Kaunter Bayaran) — south-east community disbursement kiosk
//   4. Market (Pasar Komuniti) — west open-air Malaysian pasar with striped awning
// Surrounding blocks are residential shophouse & kampung districts and tropical parks.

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

export type BlockKind = 'district' | 'civic' | 'park';
export interface BlockLayout { kind: BlockKind; district: string | null; rect: Rect }
export interface HouseLayout { district: string; rect: Rect; door: Point; yard: Rect; style: number; kampung: boolean }
export interface TreeLayout extends Point { variant: number }
export interface HomeLayout { citizenId: string; district: string; house: number; yard: Rect; start: Point }

export type LandmarkKind = 'aidOffice' | 'documents' | 'payment' | 'market';
export interface LandmarkLayout {
  kind: LandmarkKind;
  rect: Rect;
  station: Point;
  /** Facing yaw in radians (0 = north / -Z, Math.PI = south / +Z, Math.PI/2 = west / -X, -Math.PI/2 = east / +X). */
  facing: number;
}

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
  aidOffice: { rect: Rect; door: Point; zone: Rect };
  /** The 4 distinct landmarked civic stops around the Civic Block. */
  landmarks: LandmarkLayout[];
  /** Streetlamps lining the central civic promenade. */
  lamps: Point[];
  /** The walk around the civic block that extra journey markers sit on. */
  civicLoop: { start: Point; ring: Rect };
  /** Where the player spawns facing straight north (-Z) toward Stop 1 (Aid Office). */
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

/** Builds the whole town plan for one world. The same world always gives the same plan. */
export function buildLayout(world: WorldData): WorldLayout {
  const districts = townDistricts(world);
  const slotCount = districts.length + 1;
  const gridCols = Math.max(2, Math.ceil(Math.sqrt(slotCount)));
  const gridRows = Math.max(2, Math.ceil(slotCount / gridCols));
  const cols = gridCols * BLOCK_W + (gridCols + 1) * ROAD;
  const rows = gridRows * BLOCK_H + (gridRows + 1) * ROAD;
  const tiles = roadGrid(cols, rows);

  const civic = { c: Math.floor((gridCols - 1) / 2), r: Math.floor((gridRows - 1) / 2) };
  const others: { c: number; r: number }[] = [];
  for (let r = 0; r < gridRows; r += 1) {
    for (let c = 0; c < gridCols; c += 1) if (c !== civic.c || r !== civic.r) others.push({ c, r });
  }
  // Districts nearest the middle first, so the first districts in the list are a short walk from the aid office.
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
    civicLoop: { start: { x: 0, y: 0 }, ring: { x: 0, y: 0, w: 0, h: 0 } },
    spawn: { x: 0, y: 0 },
    featuredNeighbourPos: { x: 0, y: 0 },
    plazaSlots: [],
    carSpawn: { x: 0, y: 0, angle: 0 },
    homes: [],
    districts,
  };

  addCivicBlock(layout, blockOrigin(civic.c, civic.r));
  others.forEach((slot, index) => {
    const origin = blockOrigin(slot.c, slot.r);
    const district = districts[index];
    if (district === undefined) addParkBlock(layout, origin, index);
    else addDistrictBlock(layout, origin, district, index, world);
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

/**
 * The civic block: Aid Office (Stop 1) on the north plaza, Documents Counter (Stop 2) on the east,
 * Payment Counter (Stop 3) on the south-east, and Community Market / Pasar (Stop 4) on the west,
 * joined by a wide sunny central boulevard with clear sightlines from spawn straight to Stop 1.
 */
function addCivicBlock(layout: WorldLayout, origin: Point) {
  const { x: bx, y: by } = origin;
  paintBlock(layout, origin, TILES.parkGrass);

  // Grand central plaza & boulevard leading straight from southern avenue to the Aid Office
  paint(layout, bx + 4, by + 5, 10, 4, TILES.plaza);
  paint(layout, bx + 7, by + 9, 4, 5, TILES.plaza);
  // Side walkways to Documents Counter (east), Payment Counter (south-east), and Market (west)
  paint(layout, bx + 3, by + 7, 12, 2, TILES.plaza);
  paint(layout, bx + 11, by + 10, 4, 3, TILES.path);
  paint(layout, bx + 3, by + 10, 4, 1, TILES.path);

  // Decorative reflective pond in the south-west lawn, well clear of roads and stops
  paint(layout, bx + 1, by + 11, 3, 2, TILES.water);
  layout.ponds.push(tileRect(bx + 1, by + 11, 3, 2));

  // Stop 1: Aid Office (Pejabat Bantuan)
  const aidRect = tileRect(bx + 5, by + 1, 8, 4);
  const door = { x: (bx + 9) * TILE, y: (by + 5) * TILE };
  const stop1 = { x: (bx + 9) * TILE, y: (by + 6.4) * TILE };
  layout.aidOffice = {
    rect: aidRect,
    door,
    zone: { x: door.x - 1.5 * TILE, y: door.y - 4, w: 3 * TILE, h: 1.5 * TILE },
  };

  // Stop 2: Documents Counter (Kaunter Dokumen) — east side facing west into the plaza
  const docsRect = tileRect(bx + 14.5, by + 5.8, 2.8, 3.2);
  const stop2 = { x: (bx + 13.4) * TILE, y: (by + 7.4) * TILE };

  // Stop 3: Payment Counter (Kaunter Bayaran) — south-east facing west/north-west
  const payRect = tileRect(bx + 14.5, by + 10.3, 2.8, 2.6);
  const stop3 = { x: (bx + 13.4) * TILE, y: (by + 11.6) * TILE };

  // Stop 4: Community Market (Pasar Komuniti) — west side facing east into the plaza
  const marketRect = tileRect(bx + 0.7, by + 6.0, 2.8, 3.8);
  const stop4 = { x: (bx + 4.5) * TILE, y: (by + 7.9) * TILE };

  layout.landmarks = [
    { kind: 'aidOffice', rect: aidRect, station: stop1, facing: Math.PI },
    { kind: 'documents', rect: docsRect, station: stop2, facing: Math.PI / 2 },
    { kind: 'payment', rect: payRect, station: stop3, facing: Math.PI / 2 },
    { kind: 'market', rect: marketRect, station: stop4, facing: -Math.PI / 2 },
  ];

  // Player spawns on the central civic avenue facing straight North (-Z) toward Stop 1 (24.8m straight ahead)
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

  // Warm streetlamps framing the central promenade without blocking the avenue
  layout.lamps = [
    { x: (bx + 6.6) * TILE, y: (by + 11.4) * TILE },
    { x: (bx + 11.4) * TILE, y: (by + 11.4) * TILE },
    { x: (bx + 6.6) * TILE, y: (by + 7.4) * TILE },
    { x: (bx + 11.4) * TILE, y: (by + 7.4) * TILE },
  ];

  layout.civicLoop = {
    start: stop1,
    ring: { x: (bx + 0.5) * TILE, y: (by + 0.5) * TILE, w: (BLOCK_W - 1) * TILE, h: (BLOCK_H - 1) * TILE },
  };
  layout.blocks.push({ kind: 'civic', district: null, rect: tileRect(bx, by, BLOCK_W, BLOCK_H) });

  // Perimeter tropical rain trees & palms framing the civic plaza (leaving the central avenue wide open)
  const treeTiles: [number, number][] = [
    [2, 2], [2, 4.5], [15.5, 2], [15.5, 4.5],
    [5.2, 11.8], [12.5, 13.0], [16.4, 13.2], [1.6, 10.2],
  ];
  treeTiles.forEach(([tx, ty], index) => layout.trees.push({ ...tileCentre(bx + tx, by + ty), variant: index % 2 }));
}

/** A spare block: a tropical community park with crossing footpaths and seeded rain/palm trees. */
function addParkBlock(layout: WorldLayout, origin: Point, index: number) {
  const { x: bx, y: by } = origin;
  paintBlock(layout, origin, TILES.parkGrass);
  paint(layout, bx + 1, by + 7, BLOCK_W - 2, 1, TILES.path);
  paint(layout, bx + 9, by + 1, 1, BLOCK_H - 2, TILES.path);
  layout.blocks.push({ kind: 'park', district: null, rect: tileRect(bx, by, BLOCK_W, BLOCK_H) });
  const random = seededRandom(hashString(`park:${index}`));
  for (let ty = 2; ty < BLOCK_H - 1; ty += 3) {
    for (let tx = 2; tx < BLOCK_W - 1; tx += 3) {
      if (Math.abs(ty - 7) < 2 || Math.abs(tx - 9) < 2 || random() < 0.35) continue;
      layout.trees.push({ ...tileCentre(bx + tx, by + ty), variant: Math.floor(random() * 2) });
    }
  }
}

/** One district's block: Malaysian shophouses & kampung houses (one per three residents, 3 to 15), trees, and residents. */
function addDistrictBlock(layout: WorldLayout, origin: Point, district: string, index: number, world: WorldData) {
  const { x: bx, y: by } = origin;
  paintBlock(layout, origin, TILES.grass);
  layout.blocks.push({ kind: 'district', district, rect: tileRect(bx, by, BLOCK_W, BLOCK_H) });

  const residents = world.citizens.filter((citizen) => citizen.district === district);
  const houseCount = Math.min(MAX_HOUSES, Math.max(MIN_HOUSES, Math.ceil(residents.length / PEOPLE_PER_HOUSE)));
  const crowded = residents.length / houseCount > CROWDED;
  const random = seededRandom(hashString(`district:${district}`));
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
 * Where `count` journey markers stand:
 *   1 -> Aid Office front plaza
 *   2 -> Documents Counter pavilion
 *   3 -> Payment Counter kiosk
 *   4 -> Community Market / Pasar
 *   5+ -> Additional civic promenade points clockwise around the Civic Block
 */
export function stationPoints(layout: WorldLayout, count: number): Point[] {
  if (count <= 0) return [];
  const points: Point[] = [];
  for (let i = 0; i < Math.min(count, layout.landmarks.length); i += 1) {
    const landmark = layout.landmarks[i];
    if (landmark) points.push({ ...landmark.station });
  }
  if (count <= points.length) return points;

  const { ring } = layout.civicLoop;
  const bx = ring.x - 0.5 * TILE;
  const by = ring.y - 0.5 * TILE;
  const extras: Point[] = [
    { x: bx + 4.2 * TILE, y: by + 4.4 * TILE },
    { x: bx + 13.8 * TILE, y: by + 4.4 * TILE },
    { x: bx + 5.2 * TILE, y: by + 11.4 * TILE },
  ];
  let extraIndex = 0;
  while (points.length < count && extraIndex < extras.length) {
    const pt = extras[extraIndex];
    if (pt) points.push({ ...pt });
    extraIndex += 1;
  }

  const remaining = count - points.length;
  if (remaining > 0) {
    const perimeter = 2 * (ring.w + ring.h);
    for (let i = 0; i < remaining; i += 1) {
      const along = (ring.w * 0.25 + (perimeter * i) / Math.max(remaining, 1)) % perimeter;
      points.push(pointOnRing(ring, along));
    }
  }
  return points;
}

/** The point a given distance clockwise round a rect's edge from its bottom-right corner, heading left. */
function pointOnRing(ring: Rect, along: number): Point {
  const bottom = ring.y + ring.h;
  const right = ring.x + ring.w;
  if (along <= ring.w) return { x: right - along, y: bottom };
  if (along <= ring.w + ring.h) return { x: ring.x, y: bottom - (along - ring.w) };
  if (along <= 2 * ring.w + ring.h) return { x: ring.x + (along - ring.w - ring.h), y: ring.y };
  return { x: right, y: ring.y + (along - 2 * ring.w - ring.h) };
}
