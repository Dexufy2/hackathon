import type { GameEvents, PolicyVersion, WorldCitizen, WorldData } from '../types';
import { worldPalette } from '../ui/palette';
import { buildLayout, type Rect } from './layout';

// The engine's door for the route and the UI lane. Importing this file is cheap: Phaser and the scene load only when
// mount() runs (a dynamic import), so the game adds nothing to any other screen and a failed load is a rejected promise
// the screen's error boundary can show.
//
//   const engine = await mount(container, world, events);   // the town, townsfolk wandering, camera on the aid office
//   engine.startJourney(citizenId, 'original');             // play as that citizen: they start at home, markers 1..n
//   engine.setVersion('amended');                           // townsfolk change look; an active walk restarts
//   engine.setPaused(true);                                 // while a card or the pause menu is open
//   engine.destroy();                                       // on unmount
//
// Keys the engine handles itself: WASD or arrows to walk, E or F to interact (the next marker when standing on it,
// else the nearest citizen), T to switch version (only when world.hasAmendment). It reports through GameEvents:
//   onTalk(citizenId)                        E next to a townsperson
//   onToggle(version)                        after T switched the version (setVersion never calls it)
//   onQuestProgress('journey', done, total)  done markers reached of total; (0, total) whenever a walk starts. total is
//                                            the walk's length: up to and including the first blocked step. The step just
//                                            reached is journeyOf(citizen, version).steps[done - 1].
// M (map) and Esc (pause) belong to the UI lane; the engine ignores them.

export { JOURNEY_QUEST_ID } from './constants';
export { journeyOf, walkLength } from './journey';
export { npcVisual, type NpcVisual } from './npcVisual';

export interface MinimapData {
  width: number;
  height: number;
  blocks: { kind: 'district' | 'civic' | 'park'; district: string | null; rect: Rect }[];
  aidOffice: Rect;
  player: { x: number; y: number } | null;
  citizens: { id: string; x: number; y: number; change: WorldCitizen['change'] }[];
  stations: { x: number; y: number; state: 'done' | 'next' | 'later' }[];
}

export interface WorldEngine {
  startJourney(citizenId: string, version: PolicyVersion): void;
  setVersion(version: PolicyVersion): void;
  setPaused(paused: boolean): void;
  focusCitizen(citizenId: string): void;
  getMinimap(): MinimapData;
  destroy(): void;
}

/** Starts the town inside container and resolves once it is drawn. */
export async function mount(container: HTMLElement, world: WorldData, events: GameEvents): Promise<WorldEngine> {
  const [Phaser, { WorldScene }] = await Promise.all([import('phaser'), import('./WorldScene')]);
  const layout = buildLayout(world);

  return new Promise<WorldEngine>((resolve, reject) => {
    let game: InstanceType<typeof Phaser.Game> | null = null;
    const onReady = (scene: InstanceType<typeof WorldScene>) => {
      const owned = game;
      let destroyed = false;
      // The HUD can resize the canvas parent without a window resize; skip zero-size or detached frames so WebGL
      // never tries to resize a framebuffer to 0×0 during mount/unmount transitions.
      const resize = new ResizeObserver(() => {
        if (destroyed || !container.isConnected) return;
        const rect = container.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1) return;
        if (scene.scale.getParentBounds()) scene.scale.refresh();
      });
      resize.observe(container);
      resolve({
        startJourney: (citizenId, version) => scene.startJourney(citizenId, version),
        setVersion: (version) => scene.setVersion(version),
        setPaused: (paused) => scene.setPaused(paused),
        focusCitizen: (citizenId) => scene.focusCitizen(citizenId),
        getMinimap: () => ({
          width: layout.width,
          height: layout.height,
          blocks: layout.blocks,
          aidOffice: layout.aidOffice.rect,
          ...scene.minimap(),
        }),
        destroy: () => {
          destroyed = true;
          resize.disconnect();
          owned?.destroy(true);
        },
      });
    };
    try {
      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: container,
        backgroundColor: worldPalette.road.css,
        banner: false,
        audio: { noAudio: true },
        physics: { default: 'arcade', arcade: { debug: false } },
        scale: { mode: Phaser.Scale.RESIZE, width: container.clientWidth || 960, height: container.clientHeight || 600 },
        render: { antialias: true, powerPreference: 'high-performance' },
        fps: { target: 60 },
        scene: new WorldScene({ world, layout, events, onReady }),
      });
    } catch (error) {
      reject(error instanceof Error ? error : new Error('The game could not start.'));
    }
  });
}
