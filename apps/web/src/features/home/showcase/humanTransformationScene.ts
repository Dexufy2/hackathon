import { people, type BarrierId, type PersonKind } from './humanTransformationContent';

// Geometry for Page 03's landscape, in the owner reference's own units: the scene is 780 wide, nine people stand 86
// apart in one row, and the hills, feet and labels are measured up from the bottom edge. The height follows the
// stage's shape, so extra height becomes sky and the row never changes size against the width. Two systems are built
// into the land: Page 01's particles are the faint field across the sky and the stipple on the far ridge; Page 02's
// network nodes stand along that ridge. For the entrance every particle and node also knows where it starts (a
// sunflower disc, and a ring around it) and where the two converge.

export const SCENE_WIDTH = 780;
const MIN_HEIGHT = 236;
const MAX_HEIGHT = 560;
const DEFAULT_HEIGHT = 300;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Feet above the bottom edge for depths 0 (front) to 2 (back). */
const FEET = [48, 63, 56];

/** Head-centre height above the feet, and drawing scale, for each kind of figure. */
export const figureSize: Record<PersonKind, { scale: number; head: number }> = {
  elderWoman: { scale: .93, head: 96 },
  worker: { scale: 1, head: 100 },
  farmer: { scale: .99, head: 100 },
  mother: { scale: .95, head: 100 },
  youngWoman: { scale: .95, head: 100 },
  father: { scale: 1, head: 100 },
  wheelchair: { scale: 1.02, head: 83 },
  elderMan: { scale: .95, head: 97 },
  caneUser: { scale: .99, head: 100 },
};

export interface Placed {
  index: number;
  kind: PersonKind;
  x: number;
  /** Ground under the feet, in scene units from the top. */
  y: number;
  scale: number;
  barrier?: BarrierId;
  head: { x: number; y: number };
  marker?: { ring: number; toward: 1 | -1; path: string; dot: { x: number; y: number } };
}

interface Travel {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  delay: number;
}

export interface Particle extends Travel {
  id: number;
  x: number;
  y: number;
  r: number;
  opacity: number;
}

export interface Node extends Travel {
  id: number;
  x: number;
  y: number;
  /** A barrier marker's end node; otherwise a node on the ridge. */
  barrier?: BarrierId;
  spoke: { dx: number; dy: number };
  chord: { dx: number; dy: number };
}

export interface Scene {
  width: number;
  height: number;
  nearHill: string;
  farHill: string;
  people: Placed[];
  particles: Particle[];
  nodes: Node[];
  links: [number, number][];
}

/** The scene's height in units for a stage of this size, or a sensible default before the stage is measured. */
export function sceneHeight(width: number, height: number) {
  if (!width || !height) return DEFAULT_HEIGHT;
  return Math.round(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, (SCENE_WIDTH * height) / width)));
}

/** A low-discrepancy sequence, so scatter is even without looking gridded. */
function halton(index: number, base: number) {
  let result = 0;
  let fraction = 1 / base;
  let value = index + 1;
  while (value > 0) {
    result += fraction * (value % base);
    value = Math.floor(value / base);
    fraction /= base;
  }
  return result;
}

const round = (value: number) => Math.round(value * 10) / 10;

type Point = readonly [number, number];
type Segment = readonly [Point, Point, Point, Point];

/** Catmull-Rom through points given as [x, height above the bottom], as cubic Bezier segments. */
function curve(points: readonly Point[]): Segment[] {
  return points.slice(0, -1).map((b, index) => {
    const a = points[Math.max(0, index - 1)]!;
    const c = points[index + 1]!;
    const e = points[Math.min(points.length - 1, index + 2)]!;
    return [b, [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6], [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6], c] as const;
  });
}

/** A smooth closed hill, filled down to the bottom edge. */
function hill(segments: Segment[], height: number) {
  const y = (up: number) => round(height - up);
  const [first] = segments[0]!;
  const body = segments.map(([, c1, c2, end]) => `C${round(c1[0])} ${y(c1[1])} ${round(c2[0])} ${y(c2[1])} ${end[0]} ${y(end[1])}`).join('');
  return `M${first[0]} ${y(first[1])}${body}V${height + 2}H${first[0]}Z`;
}

/** The curve's height above the bottom at x, read off a dense polyline of the same Bezier segments. */
function sampler(segments: Segment[]) {
  const line: Point[] = segments.flatMap(([p0, p1, p2, p3]) => Array.from({ length: 24 }, (_, step) => {
    const t = step / 24;
    const u = 1 - t;
    const at = (axis: 0 | 1) => u * u * u * p0[axis] + 3 * u * u * t * p1[axis] + 3 * u * t * t * p2[axis] + t * t * t * p3[axis];
    return [at(0), at(1)] as const;
  }));
  return (x: number) => {
    const index = line.findIndex((point) => point[0] >= x);
    if (index <= 0) return line[Math.max(0, index)]?.[1] ?? 0;
    const [x0, y0] = line[index - 1]!;
    const [x1, y1] = line[index]!;
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1);
  };
}

// The reference's horizon, smoothed: the near hills it draws, and a paler range behind them.
const NEAR = curve([[-30, 66], [0, 75], [90, 124], [200, 92], [300, 138], [400, 92], [510, 130], [630, 92], [780, 130], [810, 126]]);
const FAR = curve([[-30, 150], [40, 168], [150, 148], [250, 184], [360, 156], [460, 190], [580, 160], [690, 186], [810, 162]]);
const farRidgeAt = sampler(FAR);

export function buildScene(height: number): Scene {
  const centre = { x: SCENE_WIDTH / 2, y: Math.round(height * .42) };

  const placed: Placed[] = people.map((slot, index) => {
    const size = figureSize[slot.kind];
    const x = 45 + index * 86;
    const y = height - FEET[slot.depth]!;
    const head = { x: slot.kind === 'wheelchair' ? x - 3 : x, y: round(y - size.head * size.scale) };
    const ring = slot.kind === 'wheelchair' ? 14.5 : 15.5;
    // Callouts point right, as in the reference. One that starts in the left half but near the centre points left
    // instead, so its label never meets the divider at rest, and rises higher to clear the label beside it.
    const toward: 1 | -1 = head.x > SCENE_WIDTH / 2 - 120 && head.x < SCENE_WIDTH / 2 ? -1 : 1;
    const rise = toward < 0 ? 44 : 26;
    const marker = slot.barrier
      ? {
        ring,
        toward,
        path: `M${head.x} ${round(head.y - ring)}V${round(head.y - ring - rise)}H${head.x + 22 * toward}`,
        dot: { x: head.x + 22 * toward, y: round(head.y - ring - rise) },
      }
      : undefined;
    return { index, kind: slot.kind, x, y, scale: size.scale, barrier: slot.barrier, head, marker };
  });

  // Particles: a faint field across the sky, and stipple along the far ridge, densest at its crest.
  const skyFloor = height - 96;
  const field = Array.from({ length: 96 }, (_, index) => ({
    x: round(6 + halton(index, 2) * (SCENE_WIDTH - 12)),
    y: round(10 + halton(index, 3) * Math.max(40, skyFloor - 10)),
    r: index % 7 === 0 ? 1.8 : 1.05,
    opacity: index % 7 === 0 ? .5 : .38,
  }));
  const stipple = Array.from({ length: 70 }, (_, index) => {
    const x = round(((index + .5) / 70) * SCENE_WIDTH + (halton(index, 3) - .5) * 8);
    const sink = halton(index, 2) * 26;
    return { x, y: round(height - farRidgeAt(x) + 3 + sink), r: index % 9 === 0 ? 1.7 : 1.15, opacity: round(.7 - (sink / 26) * .45) };
  });
  const finals = [...field, ...stipple];
  const disc = finals
    .map((_, index) => {
      const share = Math.sqrt((index + .5) / finals.length);
      const angle = index * GOLDEN;
      return { share, x: centre.x + Math.cos(angle) * 64 * share, y: centre.y + Math.sin(angle) * 64 * share };
    })
    .sort((a, b) => a.x - b.x);
  const order = finals.map((_, index) => index).sort((a, b) => finals[a]!.x - finals[b]!.x);
  const particles: Particle[] = order.map((finalIndex, rank) => {
    const end = finals[finalIndex]!;
    const start = disc[rank]!;
    return {
      id: finalIndex,
      ...end,
      ax: round(start.x - end.x), ay: round(start.y - end.y),
      bx: round(centre.x + (start.x - centre.x) * .3 - end.x), by: round(centre.y + (start.y - centre.y) * .3 - end.y),
      delay: Math.round(start.share * 300),
    };
  });

  // Nodes: eight on the far ridge between the people, and the three barrier markers' end nodes.
  const ridge = Array.from({ length: 8 }, (_, index) => {
    const x = 88 + index * 86;
    return { x, y: round(height - farRidgeAt(x) - 7) };
  });
  const ends = placed.filter((person) => person.marker).map((person) => ({ ...person.marker!.dot, barrier: person.barrier }));
  const spots: { x: number; y: number; barrier?: BarrierId }[] = [...ridge, ...ends];
  const ring = spots.map((_, index) => {
    const angle = -Math.PI / 2 + (index / spots.length) * Math.PI * 2;
    return { angle, x: centre.x + Math.cos(angle) * 128, y: centre.y + Math.sin(angle) * Math.min(86, height * .3) };
  });
  const nodes: Node[] = spots.map((spot, index) => {
    const start = ring[index]!;
    const next = ring[(index + 1) % ring.length]!;
    const tight = { x: centre.x + Math.cos(start.angle) * 40, y: centre.y + Math.sin(start.angle) * 28 };
    return {
      id: index,
      x: spot.x,
      y: spot.y,
      barrier: spot.barrier,
      ax: round(start.x - spot.x), ay: round(start.y - spot.y),
      bx: round(tight.x - spot.x), by: round(tight.y - spot.y),
      delay: 600 + index * 46,
      spoke: { dx: round(centre.x - start.x), dy: round(centre.y - start.y) },
      chord: { dx: round(next.x - start.x), dy: round(next.y - start.y) },
    };
  });
  // The ridge nodes in a chain, and each barrier's end node to the ridge node nearest it.
  const links: [number, number][] = ridge.slice(1).map((_, index) => [index, index + 1] as [number, number]);
  ends.forEach((end, offset) => {
    let nearest = 0;
    ridge.forEach((node, index) => { if (Math.abs(node.x - end.x) < Math.abs(ridge[nearest]!.x - end.x)) nearest = index; });
    links.push([nearest, ridge.length + offset]);
  });

  return {
    width: SCENE_WIDTH,
    height,
    nearHill: hill(NEAR, height),
    farHill: hill(FAR, height),
    people: placed,
    particles,
    nodes,
    links,
  };
}
