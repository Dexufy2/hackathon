import type { GameEvents, PolicyVersion, WorldCitizen, WorldData } from '../types';
import { buildLayout, type Rect } from './layout';
import type { StopKind } from './stops';

// The engine's door for the route and the UI lane. Importing this file is cheap: Three.js and World3DScene load only
// when mount() runs (a dynamic import), so the 3D engine adds nothing to the main bundle and a failed WebGL load is a
// rejected promise the screen's error boundary can show.
//
//   const engine = await mount(container, world, events);   // 3D Malaysian civic town, townsfolk wandering
//   engine.startJourney(citizenId, 'original');             // behind-the-shoulder spawn facing Stop 1 + car + neighbour
//   engine.setVersion('amended');                           // townsfolk react live; journey markers update
//   engine.setPaused(true);                                 // while a card or the pause menu is open
//   engine.destroy();                                       // clean WebGL, ResizeObserver & DOM disposal
//
// Keys the engine handles itself:
//   WASD / Arrows  walk (on foot) or drive/steer (in car)
//   Mouse drag / Q / C  look around (orbit the camera left / right)
//   E              interact with the next journey stop or talk to the nearest townsperson
//   F              enter / exit the drivable Malaysian civic car
//   V              toggle Third-Person (default) <-> First-Person view
//   T              switch policy version (only when world.hasAmendment)
// M (map) and Esc (pause) belong to the UI lane; the engine ignores them.

export { worldSound } from './audio';
export { JOURNEY_QUEST_ID } from './constants';
export { journeyOf, walkLength } from './journey';
export { npcVisual, type NpcVisual } from './npcVisual';
export { placeKey, stopPlan, type StopKind, type StopPlan } from './stops';

export interface MinimapData {
  width: number;
  height: number;
  blocks: { kind: 'district' | 'civic' | 'park'; district: string | null; rect: Rect }[];
  /** The aid office when the policy has one, else the grand hall at the head of the plaza. */
  aidOffice: Rect;
  /** Every civic building in town, named by its kind (see place.<kind> in story/strings.ts). */
  buildings: { kind: StopKind; rect: Rect }[];
  player: { x: number; y: number } | null;
  citizens: { id: string; x: number; y: number; change: WorldCitizen['change'] }[];
  stations: { x: number; y: number; state: 'done' | 'next' | 'later' }[];
  /** The camera's facing: yaw in radians (forward is -sin, -cos in map x, y) and vertical field of view in degrees. */
  view: { yaw: number; fov: number };
}

export interface WorldEngine {
  startJourney(citizenId: string, version: PolicyVersion): void;
  setVersion(version: PolicyVersion): void;
  setPaused(paused: boolean): void;
  focusCitizen(citizenId: string): void;
  getMinimap(): MinimapData;
  destroy(): void;
}

/** Lazily loads Three.js, mounts the 3D Malaysian civic town inside container, and resolves once ready. */
export async function mount(container: HTMLElement, world: WorldData, events: GameEvents): Promise<WorldEngine> {
  const { World3DScene } = await import('./World3DScene');
  const layout = buildLayout(world);
  const scene = new World3DScene(container, world, layout, events);

  return {
    startJourney: (citizenId, version) => scene.startJourney(citizenId, version),
    setVersion: (version) => scene.setVersion(version),
    setPaused: (paused) => scene.setPaused(paused),
    focusCitizen: (citizenId) => scene.focusCitizen(citizenId),
    getMinimap: () => ({
      width: layout.width,
      height: layout.height,
      blocks: layout.blocks,
      aidOffice: layout.aidOffice.rect,
      buildings: layout.landmarks.map(({ kind, rect }) => ({ kind, rect })),
      ...scene.minimap(),
    }),
    destroy: () => scene.destroy(),
  };
}
