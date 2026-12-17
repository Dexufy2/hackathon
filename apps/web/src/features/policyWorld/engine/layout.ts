import type { WorldData } from '../types';
import { hashString, seededRandom, shuffled } from './rng';

// The town plan, worked out from the project's districts before Phaser starts. Pure, so it is tested without a canvas.
// The town is a grid of city blocks with three-tile roads between and around them. The block nearest the middle is the
// civic block (the aid office, a plaza and a park); each district gets one block of houses, nearest the middle first;
// spare blocks become parks. Each citizen lives in a house of their district and wanders its front yard.
// Units: tile grids are in tiles; every rect and point a game object or the minimap uses is in pixels.

export const TILE = 32;
export const BLOCK_W = 18;
export const BLOCK_H = 14;
export const ROAD = 3;
/** The house roof colours a district can take; districts cycle through them. */
export const HOUSE_STYLES = 6;

/** Tile indices in the generated tileset, in the order textures.ts draws them. */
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
export interface HouseLayout { district: string; rect: Rect; door: Point; yard: Rect; style: number }
export interface TreeLayout extends Point { variant: number }
export interface HomeLayout { citizenId: string; district: string; house: number; yard: Rect; start: Point }

export interface WorldLayout {
  /** Size in pixels. */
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
  /** The walk around the civic block that journey markers sit on: the aid office's plaza first, then the pavement ring. */
  civicLoop: { start: Point; ring: Rect };
  spawn: Point;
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
    civicLoop: { start: { x: 0, y: 0 }, ring: { x: 0, y: 0, w: 0, h: 0 } },
    spawn: { x: 0, y: 0 },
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

/** The aid office, its plaza and the park around it; the officer starts on the plaza with the car on the road below. */
function addCivicBlock(layout: WorldLayout, origin: Point) {
  const { x: bx, y: by } = origin;
  paintBlock(layout, origin, TILES.parkGrass);
  paint(layout, bx + 4, by + 6, 10, 2, TILES.plaza);
  paint(layout, bx + 1, by + 10, BLOCK_W - 2, 1, TILES.path);
  paint(layout, bx + 8, by + 8, 2, BLOCK_H - 9, TILES.path);
  paint(layout, bx + 12, by + 11, 4, 2, TILES.water);
  layout.ponds.push(tileRect(bx + 12, by + 11, 4, 2));

  const door = { x: (bx + 9) * TILE, y: (by + 6) * TILE };
  layout.aidOffice = {
    rect: tileRect(bx + 5, by + 1, 8, 5),
    door,
    zone: { x: door.x - 1.5 * TILE, y: door.y - 4, w: 3 * TILE, h: 1.25 * TILE },
  };
  layout.spawn = { x: door.x, y: door.y + 1.5 * TILE };
  layout.civicLoop = {
    start: { x: door.x, y: door.y + 0.75 * TILE },
    ring: { x: (bx + 0.5) * TILE, y: (by + 0.5) * TILE, w: (BLOCK_W - 1) * TILE, h: (BLOCK_H - 1) * TILE },
  };
  layout.carSpawn = { x: (bx + 12) * TILE, y: (by + BLOCK_H + 0.5) * TILE, angle: 0 };
  layout.blocks.push({ kind: 'civic', district: null, rect: tileRect(bx, by, BLOCK_W, BLOCK_H) });

  const treeTiles: [number, number][] = [
    [2, 2], [2, 5], [15, 2], [15, 5], [2, 8], [5, 8], [12, 8], [15, 8], [3, 12], [6, 12], [11, 12],
  ];
  treeTiles.forEach(([tx, ty], index) => layout.trees.push({ ...tileCentre(bx + tx, by + ty), variant: index % 2 }));
}

/** A spare block: a lawn with a crossing path and seeded trees. */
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

/** One district's block: its houses (one per three residents, 3 to 15), trees in spare plots, and its residents. */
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
    layout.houses.push({ district, rect: tileRect(hx, hy, 2, 2), door: { x: (hx + 1) * TILE, y: (hy + 2) * TILE }, yard, style });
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

/** Where count journey markers stand: the first on the aid office's plaza, the rest spaced evenly clockwise round the
 * civic block's pavement, starting from the middle of its bottom edge. */
export function stationPoints(layout: WorldLayout, count: number): Point[] {
  if (count <= 0) return [];
  const { start, ring } = layout.civicLoop;
  const points: Point[] = [{ ...start }];
  const perimeter = 2 * (ring.w + ring.h);
  const others = count - 1;
  for (let index = 0; index < others; index += 1) {
    const along = (ring.w / 2 + (perimeter * index) / Math.max(others, 1)) % perimeter;
    points.push(pointOnRing(ring, along));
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
