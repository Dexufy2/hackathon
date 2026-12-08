import { EDGE_CASES, EDGE_CASES_PER_ROUND, JUDGE_LIMIT, SEEDED_CITIZENS, SIMULATION_BATCH, type Focus } from './intelligenceAtlasContent';

// The landscape's geometry, laid out in the stage's own pixels so circles stay round at any panel size. It follows the
// owner's reference (an 820 × 330 stage): stations sit at the reference's fractions of the width, and every size is in
// reference units `u`, scaled to fit the stage. Left to right in the order a test run reaches them: the inputs, round
// 1's 100 citizens, the up to 24 edge cases around the architect that proposes them, the findings. The swarm's small
// irregularities come from one seeded generator, so the landscape is the same on every visit.

export interface Point { x: number; y: number }
export interface Citizen extends Point { id: number; batch: number; r: number; opacity: number }
export interface EdgeCase extends Point { id: number; round: 2 | 3; r: number }
export interface Card extends Point { width: number; height: number }

export interface Scene {
  width: number;
  height: number;
  /** One reference unit in stage pixels. */
  u: number;
  /** The open sky between the header and the stage's foot, where the camera may bring a station. */
  viewTop: number;
  viewBottom: number;
  cy: number;
  labelY: number;
  rings: { x: number; y: number; rx: number; ry: number }[];
  inputs: Card;
  citizens: Point & { rx: number; ry: number; points: Citizen[] };
  edges: Point & { rx: number; ry: number; points: EdgeCase[] };
  findings: Card;
  /** Each unclear journey: its node (`dot`) and the ring drawn around it. */
  unclear: (Point & { r: number; dot: number })[];
  streams: Record<StreamId, string[]>;
}

export type StreamId = 'inputs' | 'swarm' | 'findings';

/** mulberry32: a small seeded generator, so the swarm keeps its shape between visits and between tests. */
function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const golden = Math.PI * (3 - Math.sqrt(5));
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round = (value: number) => Math.round(value * 10) / 10;

/** Round 1 on a unit disc: a sunflower of 100, generated from the centre out, with a little seeded unevenness. */
const unitCitizens = (() => {
  const random = seeded(20261208);
  return Array.from({ length: SEEDED_CITIZENS }, (_, id) => {
    const angle = id * golden;
    const reach = Math.sqrt((id + .5) / SEEDED_CITIZENS);
    return {
      id,
      x: Math.cos(angle) * reach + (random() - .5) * .05,
      y: Math.sin(angle) * reach + (random() - .5) * .06,
      size: id % 6 === 0 ? 1.55 : .85 + random() * .35,
      tone: [.5, .64, .78, .92][id % 4]! - random() * .06,
    };
  });
})();

/** A horizontal S-curve between two points, bending at the given fractions of the way across. */
function curve(from: Point, to: Point, first = .42, second = .68): string {
  const dx = to.x - from.x;
  return `M${round(from.x)} ${round(from.y)}C${round(from.x + dx * first)} ${round(from.y)} ${round(from.x + dx * second)} ${round(to.y)} ${round(to.x)} ${round(to.y)}`;
}

/** Lays the landscape into a stage of the given size, below a header `headerBottom` pixels tall. */
export function buildScene(width: number, height: number, headerBottom = height * .3): Scene {
  // The clusters and their labels span 162 units: 67 above the centre line and 95 below it to the label baseline.
  // The reference leaves 39 units of sky above them and 32 below, so the group sits a little below the middle.
  const room = Math.max(height - headerBottom, 120);
  const u = Math.max(.5, Math.min(width / 820, height / 330, room / 205));
  const free = room - 162 * u;
  const cy = headerBottom + free * .55 + 67 * u;
  const labelY = cy + 95 * u;
  const at = (fraction: number) => width * fraction;

  const rings = [0, 1, 2, 3, 4].map((index) => ({
    x: round(at(.506)), y: round(cy + 21 * u), rx: round((170 + 65 * index) * u), ry: round((28 + 17 * index) * u),
  }));

  const inputs: Card = { x: at(.0305), y: cy - 36.5 * u, width: 92 * u, height: 73 * u };

  // Round 1: the disc seen at a slight tilt; nearer (lower) citizens a touch larger and brighter.
  const swarm = { x: at(.3244), y: cy, rx: 110 * u, ry: 67 * u };
  const points: Citizen[] = unitCitizens.map((unit) => {
    const near = 1 + unit.y * .12;
    return {
      id: unit.id,
      batch: Math.floor(unit.id / SIMULATION_BATCH),
      x: round(swarm.x + unit.x * swarm.rx),
      y: round(swarm.y + unit.y * swarm.ry),
      r: round(Math.max(1.2, 2.05 * u * unit.size * near)),
      opacity: round(clamp(unit.tone * near, .35, 1)),
    };
  });

  // Rounds 2 and 3 around the architect call that proposes them: round 2's twelve nearer the centre, round 3's
  // twelve further out, each joined to the centre that proposed it.
  const hub = { x: at(.6463), y: cy, rx: 92 * u, ry: 63 * u };
  const edgePoints: EdgeCase[] = Array.from({ length: EDGE_CASES }, (_, id) => {
    const angle = (id + 1) * golden + .6;
    const reach = Math.sqrt((id + 1) / EDGE_CASES);
    return {
      id,
      round: id < EDGE_CASES_PER_ROUND ? 2 : 3,
      x: round(hub.x + Math.cos(angle) * reach * hub.rx),
      y: round(hub.y + Math.sin(angle) * reach * hub.ry),
      r: round(Math.max(4, 5 * u)),
    };
  });

  const findings: Card = { x: Math.min(at(.8415), width - 125 * u), y: cy - 36.5 * u, width: 105 * u, height: 73 * u };

  // Up to six unclear journeys go to Claude Haiku 4.5: four from round 1, two from the edge cases, picked for spread.
  const unclear = [
    ...[7, 31, 58, 86].map((id) => points[id]!),
    ...[14, 21].map((id) => edgePoints[id]!),
  ].slice(0, JUDGE_LIMIT).map(({ x, y, r }) => ({ x, y, dot: r, r: round(r + 4 * u) }));

  // Three bundles of fine streams: a fan from the inputs into the swarm, a sheaf from the swarm into the edge cases,
  // and a few lines gathering into the findings.
  const inputsRight = inputs.x + inputs.width;
  const streams: Record<StreamId, string[]> = {
    inputs: Array.from({ length: 18 }, (_, index) => curve(
      { x: inputsRight, y: cy + (-22 + 2 * index) * u },
      { x: swarm.x - 46 * u, y: cy + (-65 + 6 * index) * u },
    )),
    swarm: Array.from({ length: 18 }, (_, index) => curve(
      { x: swarm.x + (24 + 3 * index) * u, y: cy + (-52 + 6 * index) * u },
      { x: hub.x - 30 * u, y: cy + (-45 + 5 * index) * u },
      .5, .55,
    )),
    findings: Array.from({ length: 7 }, (_, index) => {
      const from = { x: hub.x + 80 * u, y: cy + (-30 + 10 * index) * u };
      const bend = from.x + (findings.x - from.x) * .56;
      return `M${round(from.x)} ${round(from.y)}Q${round(bend)} ${round(from.y)} ${round(findings.x)} ${round(cy)}`;
    }),
  };

  return {
    width, height, u,
    viewTop: headerBottom + 8,
    viewBottom: height - 10,
    cy, labelY, rings, inputs,
    citizens: { ...swarm, points },
    edges: { ...hub, points: edgePoints },
    findings, unclear, streams,
  };
}

/** The camera for a focus: the station brought to the middle of the open sky, as close as the sky's height allows,
 * without ever showing the stage's edge. The station's half height includes the reticle drawn around it. */
export function cameraFor(scene: Scene, focus: Focus): { x: number; y: number; scale: number } {
  if (focus === 'all') return { x: 0, y: 0, scale: 1 };
  const { citizens, edges, inputs, findings, width, height, u } = scene;
  const card = (box: Card) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2, half: box.height / 2 + 16 * u, zoom: 1.3 });
  const target = focus === 'inputs'
    ? card(inputs)
    : focus === 'findings'
      ? card(findings)
      : focus === 'citizens'
        ? { x: citizens.x, y: citizens.y, half: citizens.ry + 16 * u, zoom: 1.3 }
        : { x: edges.x, y: edges.y, half: edges.ry + 16 * u, zoom: 1.34 };
  const sky = scene.viewBottom - scene.viewTop;
  const zoom = Math.max(1, Math.min(target.zoom, sky / (target.half * 2)));
  const x = clamp(width / 2 - target.x * zoom, width - width * zoom, 0);
  const y = clamp((scene.viewTop + scene.viewBottom) / 2 - target.y * zoom, height - height * zoom, 0);
  return { x: round(x), y: round(y), scale: round(zoom * 1000) / 1000 };
}
