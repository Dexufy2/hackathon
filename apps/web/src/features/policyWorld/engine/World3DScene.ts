import { motionQueries } from '@constants/theme';
import * as THREE from 'three';
import { placeholderStrings, fillText } from '../ui/hudText';
import { strings as storyStrings } from '../story/strings';
import { worldPalette } from '../ui/palette';
import { batchResidents, batchTown } from './batchTown';
import { dressPlaza } from './plaza';
import { walkingRoute } from './guidedWalk';
import type { GameEvents, Lang, PolicyVersion, WorldCitizen, WorldData } from '../types';
import { worldSound } from './audio';
import { JOURNEY_QUEST_ID as JOURNEY_QUEST } from './constants';
import { journeyOf, walkLength } from './journey';
import { stopStations, type LandmarkKind, type Point, type Rect, type WorldLayout } from './layout';
import { placeKey, STOP_KINDS, stopPlan, type StopKind } from './stops';
import { npcVisual, type NpcVisual } from './npcVisual';
import {
  buildColliders,
  CAM_DEFAULT_PITCH,
  CAM_MAX_PITCH,
  CAM_MIN_PITCH,
  CAR_MAX_SPEED,
  CAR_STATION_RADIUS,
  clamp,
  computeChaseCamera,
  computeFirstPersonCamera,
  computeStopCamera,
  signFrame,
  type SignFrame,
  findCarExitPosition,
  FP_DEFAULT_PITCH,
  FP_MAX_PITCH,
  FP_MIN_PITCH,
  frameSubsteps,
  isNearCar,
  lerpAngle,
  PLAYER_WALK_SPEED,
  pxToWorld,
  selectInteractTarget,
  STATION_RADIUS,
  stepCarMovement,
  stepFootMovement,
  worldBounds,
  worldToPx,
  type CameraMode,
  type CarState,
  type ColliderBox,
  type FootState,
  type Vec2,
  type WorldBounds,
} from './physics';
import { hashString, seededRandom } from './rng';
import {
  animateCharacterRig,
  buildGround,
  buildHouses,
  buildLandmarks,
  buildSkyAndLighting,
  buildTreesAndLamps,
  createCarRig,
  createCharacterRig,
  createSharedAssets,
  createStationMarker,
  ResourceRegistry,
  styleStationMarker,
  type CarRig,
  type CharacterRig,
  type SharedAssets,
  type StationMarkerRig,
} from './worldBuilders';

// True 3D behind-the-shoulder Malaysian Civic Town + Drivable Car controller (Three.js).
// Strictly dynamically imported from engine/index.ts so Three.js never enters the main bundle.

export interface MinimapSnapshot {
  player: Point | null;
  citizens: { id: string; x: number; y: number; change: WorldCitizen['change'] }[];
  stations: { x: number; y: number; state: 'done' | 'next' | 'later' }[];
  /** Read-only camera facing for the HUD's next-stop cue: yaw in radians (forward is -sin, -cos) and vertical fov. */
  view: { yaw: number; fov: number };
}

interface NpcEntity {
  id: string;
  citizen: WorldCitizen;
  rig: CharacterRig;
  homeYard: Rect;
  activeYard: Rect;
  stationary: boolean;
  x: number;
  z: number;
  heading: number;
  targetX: number;
  targetZ: number;
  wait: number;
  speed: number;
  walkCycle: number;
  visual: NpcVisual;
  hopTimer: number;
  sparklePhase: number;
  random: () => number;
}

interface StationEntity {
  pointPx: Point;
  pos: Vec2;
  rig: StationMarkerRig;
  /** The building this stop is checked at, which names it. */
  kind: StopKind;
  /** The heading that faces the stop's building, and that building's sign. */
  faceYaw: number;
  sign: SignFrame;
}

/** How much of the town's width, from the right, an open stop card covers: its 25rem and the gap to the edge (px). */
const CARD_COVER_PX = 416;

/** Each building's sign: its English name over its Bahasa Malaysia name, from the story's place names. */
function buildingSigns(): Record<LandmarkKind, { title: string; subtitle: string }> {
  const en = storyStrings('en');
  const ms = storyStrings('ms');
  return Object.fromEntries(STOP_KINDS.map((kind) => [kind, { title: en[placeKey(kind)], subtitle: ms[placeKey(kind)] }])) as
    Record<LandmarkKind, { title: string; subtitle: string }>;
}

/** The name of a stop's building in the officer's language. */
function placeName(kind: StopKind | undefined, lang: Lang): string {
  if (!kind) return placeholderStrings[lang]['place.other'];
  return storyStrings(lang)[placeKey(kind)] || placeholderStrings[lang][placeKey(kind)];
}

export class World3DScene {
  private readonly container: HTMLElement;
  private readonly world: WorldData;
  private readonly layout: WorldLayout;
  private readonly events: GameEvents;
  private readonly reg = new ResourceRegistry();
  private readonly assets: SharedAssets;
  private readonly colliders: ColliderBox[];
  /** The town's buildings, houses, trees and ponds, without the plaza's slim props: what a stop's camera can't see through. */
  private readonly walls: ColliderBox[];
  private readonly bounds: WorldBounds;

  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;

  private readonly playerRig: CharacterRig;
  private readonly carRig: CarRig;
  private readonly npcs: NpcEntity[] = [];
  private stations: StationEntity[] = [];
  private readonly markers: StationMarkerRig[] = [];
  private readonly syncResidents: () => void;
  private readonly visibility: IntersectionObserver;
  private onScreen = true;
  private route: Vec2[] = [];
  private readonly guide = document.createElement('button');
  private readonly arrows: THREE.Mesh;
  private cardView = false;
  /** The stop whose card is open, so a resize can frame it again. */
  private cardStop: StationEntity | null = null;
  private guideState = -1;
  private readonly reducedMotion = window.matchMedia(motionQueries.reduced);
  private readonly nearby: NpcEntity[] = [];
  private width = 0;
  private height = 0;

  private version: PolicyVersion = 'original';
  private citizenId: string | null = null;
  private nextStation = 0;
  private walkEnd = 0;
  private paused = false;
  private destroyed = false;

  // Player & car simulation states
  private player: FootState;
  private car: CarState;
  private driving = false;

  // Camera state (defaults to Third-Person; V toggles Third-Person <-> First-Person anytime)
  private cameraMode: CameraMode = 'third';
  private camYaw = 0;
  private camPitch = CAM_DEFAULT_PITCH;
  private fpPitch = FP_DEFAULT_PITCH;
  private camCurrentPos = new THREE.Vector3();
  private camCurrentLook = new THREE.Vector3();
  private readonly camGoalPos = new THREE.Vector3();
  private readonly camGoalLook = new THREE.Vector3();
  private dragging = false;
  private dragPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private focusTarget: { x: number; z: number; until: number } | null = null;

  // Input tracking
  private readonly keysDown = new Set<string>();
  private rafId = 0;
  private lastFrameMs = 0;
  private elapsedSec = 0;

  // Crisp HTML DOM overlay prompts projected from 3D world coordinates
  private readonly overlay: HTMLDivElement;
  private readonly interactPill: HTMLButtonElement;
  private readonly interactLabel: HTMLSpanElement;
  private readonly carPill: HTMLButtonElement;
  private readonly carLabel: HTMLSpanElement;
  private readonly viewPill: HTMLDivElement;
  private readonly viewLabel: HTMLSpanElement;
  private readonly controlsHint: HTMLDivElement;
  private readonly resizeObserver: ResizeObserver;
  private readonly projVec = new THREE.Vector3();

  constructor(container: HTMLElement, world: WorldData, layout: WorldLayout, events: GameEvents) {
    this.container = container;
    this.world = world;
    this.layout = layout;
    this.events = events;
    this.colliders = buildColliders(layout);
    this.walls = [...this.colliders];
    this.bounds = worldBounds(layout);
    this.assets = createSharedAssets(this.reg);

    const initW = Math.max(container.clientWidth, 320);
    const initH = Math.max(container.clientHeight, 240);
    this.camera = new THREE.PerspectiveCamera(52, initW / initH, 0.2, 360);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'default',
      alpha: false,
    });
    this.width = initW;
    this.height = initH;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setSize(initW, initH, false);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.cursor = 'grab';
    container.appendChild(this.renderer.domElement);

    // Build 3D Malaysian Civic Town
    const spawnW = pxToWorld(layout.spawn);
    const carW = pxToWorld(layout.carSpawn);
    this.player = { x: spawnW.x, z: spawnW.z, heading: 0, speed: 0, walkCycle: 0 };
    this.car = { x: carW.x, z: carW.z, heading: layout.carSpawn.angle, speed: 0, steerAngle: 0, wheelSpin: 0 };

    buildSkyAndLighting(this.scene, this.reg, spawnW);
    buildGround(this.scene, layout, this.reg);
    buildLandmarks(this.scene, layout, buildingSigns(), this.reg);
    buildHouses(this.scene, layout.houses, this.reg);
    buildTreesAndLamps(this.scene, layout.trees, layout.lamps, this.assets, this.reg);
    dressPlaza(this.scene, spawnW, this.reg, this.colliders);
    batchTown(this.scene, this.reg);

    // One low strip of chevrons points towards the next stop, even when it is outside the view.
    const paths = [];
    for (const offset of [0, 1.35, 2.7]) {
      const path = new THREE.Shape();
      path.moveTo(-0.5, offset);
      path.lineTo(0, offset + 0.36);
      path.lineTo(0.5, offset);
      path.lineTo(0.5, offset - 0.22);
      path.lineTo(0, offset + 0.14);
      path.lineTo(-0.5, offset - 0.22);
      path.closePath();
      paths.push(path);
    }
    const arrows = this.reg.geo(new THREE.ShapeGeometry(paths));
    arrows.rotateX(-Math.PI / 2);
    this.arrows = new THREE.Mesh(arrows, this.reg.mat(new THREE.MeshBasicMaterial({ color: worldPalette.civicRoof.hex })));
    this.arrows.visible = false;
    this.scene.add(this.arrows);

    // Player character rig (hidden until startJourney runs)
    this.playerRig = createCharacterRig(this.assets, { isPlayer: true, styleSeed: 1 });
    this.playerRig.root.position.set(this.player.x, 0, this.player.z);
    this.playerRig.root.visible = false;
    this.scene.add(this.playerRig.root);

    // Drivable Malaysian civic car
    this.carRig = createCarRig(this.assets, this.reg);
    this.carRig.root.position.set(this.car.x, 0, this.car.z);
    this.carRig.root.rotation.y = this.car.heading;
    this.scene.add(this.carRig.root);

    // Townspeople
    this.buildNpcs();
    this.syncResidents = batchResidents(this.scene, this.npcs.map((npc) => npc.rig.root), this.reg);
    this.updateNpcs(0);
    this.syncResidents();
    this.applyVisuals(false);

    // DOM overlay for razor-sharp world-projected [E] & [F] prompt pills, view mode badge, and bottom controls hint
    const overlayBuilt = this.buildOverlay();
    this.overlay = overlayBuilt.overlay;
    this.interactPill = overlayBuilt.interactPill;
    this.interactLabel = overlayBuilt.interactLabel;
    this.carPill = overlayBuilt.carPill;
    this.carLabel = overlayBuilt.carLabel;
    this.viewPill = overlayBuilt.viewPill;
    this.viewLabel = overlayBuilt.viewLabel;
    this.controlsHint = overlayBuilt.controlsHint;
    this.guide.type = 'button';
    this.guide.className = 'pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 rounded-control border border-white bg-signboard px-4 py-2.5 text-table font-semibold text-white shadow-overlay hover:bg-signboard-hover focus-visible:outline-4 focus-visible:outline-rail-focus';
    this.guide.style.maxWidth = '94%';
    this.guide.style.width = 'max-content';
    this.guide.hidden = true;
    this.overlay.appendChild(this.guide);
    container.appendChild(this.overlay);

    // Snap initial overview camera framing the Civic Plaza & Aid Office
    this.snapCameraBehindActor();

    // Safe ResizeObserver guarding against 0x0 framebuffers during fullscreen / mount transitions
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.visibility = new IntersectionObserver(([entry]) => {
      this.onScreen = Boolean(entry?.isIntersecting);
      this.syncLoop();
    });
    this.visibility.observe(container);
    this.bindEvents();
    this.renderer.render(this.scene, this.camera);
  }

  // ---- Public WorldEngine API --------------------------------------------------------------------------------------

  startJourney(citizenId: string, version: PolicyVersion): void {
    const citizen = this.world.citizens.find((c) => c.id === citizenId);
    if (!citizen) return;

    this.citizenId = citizenId;
    this.version = version;
    this.driving = false;
    this.focusTarget = null;
    this.keysDown.clear();

    // Reset player at the civic promenade facing straight North (-Z) toward Stop 1 (Aid Office)
    const spawnW = pxToWorld(this.layout.spawn);
    this.player = { x: spawnW.x, z: spawnW.z, heading: 0, speed: 0, walkCycle: 0 };
    this.syncPlayerVisibility();
    this.playerRig.root.position.set(this.player.x, 0, this.player.z);
    this.playerRig.root.rotation.y = 0;

    // Reset civic car cleanly at the right curb facing North (-Z)
    const carW = pxToWorld(this.layout.carSpawn);
    this.car = { x: carW.x, z: carW.z, heading: this.layout.carSpawn.angle, speed: 0, steerAngle: 0, wheelSpin: 0 };
    this.syncCarRig();

    // Place featured neighbour (Azlan bin Rahman or nearest non-player citizen) cleanly at the left curb
    // and place a diverse mix of changed townsfolk on the sunny Civic Plaza so T-toggle shines live!
    this.assignCivicNpcs(citizenId);

    // Rebuild numbered 3D waypoint beacons for this citizen's journey
    this.buildStations();
    this.applyVisuals(false);

    // Snap camera looking straight down the avenue toward Stop 1 (with neighbour & car in frame). Most walks start at
    // the grand hall straight ahead; a walk that starts elsewhere turns to face its first stop.
    const first = this.stations[0];
    const toFirst = first ? Math.atan2(-(first.pos.x - spawnW.x), -(first.pos.z - spawnW.z)) : 0;
    this.player.heading = Math.abs(toFirst) < 0.02 ? 0 : toFirst;
    this.playerRig.root.rotation.y = this.player.heading;
    this.camYaw = this.player.heading;
    this.camPitch = CAM_DEFAULT_PITCH;
    this.fpPitch = FP_DEFAULT_PITCH;
    this.syncCameraFov();
    this.snapCameraBehindActor();
    this.updateOverlay();
  }

  setVersion(version: PolicyVersion): void {
    if (version === this.version) return;
    this.version = version;
    if (this.citizenId) {
      this.buildStations();
      this.applyVisuals(true);
    } else {
      this.applyVisuals(true);
    }
    this.updateOverlay();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused && this.cardView) {
      this.camera.clearViewOffset();
      this.cardView = false;
    }
    if (!paused) this.cardStop = null;
    if (paused) {
      this.keysDown.clear();
      this.player.speed = 0;
      this.car.speed = 0;
      this.dragging = false;
      this.dragPointerId = null;
      this.renderer.domElement.style.cursor = 'grab';
    }
    if (paused) this.route = [];
    this.updateOverlay();
    this.syncLoop();
  }

  focusCitizen(citizenId: string): void {
    const npc = this.npcs.find((n) => n.citizen.id === citizenId);
    if (!npc) return;
    this.focusTarget = { x: npc.x, z: npc.z, until: this.elapsedSec + 2.2 };
  }

  minimap(): MinimapSnapshot {
    const actor = this.activeActorPos();
    return {
      player: this.citizenId ? worldToPx(actor) : null,
      citizens: this.npcs
        .filter((npc) => npc.citizen.id !== this.citizenId)
        .map((npc) => {
          const px = worldToPx({ x: npc.x, z: npc.z });
          return { id: npc.citizen.id, x: px.x, y: px.y, change: npc.citizen.change };
        }),
      stations: this.stations.map((station, index) => ({
        x: station.pointPx.x,
        y: station.pointPx.y,
        state: index < this.nextStation ? 'done' : index === this.nextStation && index < this.walkEnd ? 'next' : 'later',
      })),
      view: { yaw: this.camYaw, fov: this.camera.fov },
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    worldSound.engine(null);
    this.resizeObserver.disconnect();
    this.visibility.disconnect();
    this.unbindEvents();
    this.reg.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.overlay.remove();
  }

  // ---- Townspeople & Waypoint Stations -----------------------------------------------------------------------------

  private buildNpcs(): void {
    const byId = new Map(this.world.citizens.map((citizen) => [citizen.id, citizen]));
    for (const home of this.layout.homes) {
      const citizen = byId.get(home.citizenId);
      if (!citizen) continue;
      const seed = hashString(citizen.id);
      const random = seededRandom(hashString(`walk:${citizen.id}`));
      const startW = pxToWorld(home.start);
      const rig = createCharacterRig(this.assets, {
        isPlayer: false,
        styleSeed: seed,
        outcome: citizen.outcome[this.version],
      });
      rig.root.position.set(startW.x, 0, startW.z);
      this.scene.add(rig.root);

      this.npcs.push({
        id: citizen.id,
        citizen,
        rig,
        homeYard: home.yard,
        activeYard: home.yard,
        stationary: false,
        x: startW.x,
        z: startW.z,
        heading: random() * Math.PI * 2,
        targetX: startW.x,
        targetZ: startW.z,
        wait: random() * 2.5,
        speed: 1.5 + random() * 1.1,
        walkCycle: random() * 6,
        visual: 'neutral',
        hopTimer: 0,
        sparklePhase: random() * Math.PI * 2,
        random,
      });
    }
  }

  /**
   * Positions the featured neighbour (Azlan bin Rahman if not the active player, else first non-player)
   * right at the curb beside spawn, plus up to 5 diverse townsfolk (prioritizing newly_helped & newly_blocked)
   * on the sunny central Civic Plaza so live policy toggling is immediately legible.
   */
  private assignCivicNpcs(activePlayerId: string): void {
    // Reset everyone to their residential home yard first
    for (const npc of this.npcs) {
      const isPlayer = npc.citizen.id === activePlayerId;
      npc.rig.root.visible = !isPlayer;
      npc.stationary = false;
      npc.activeYard = npc.homeYard;
      const home = this.layout.homes.find((h) => h.citizenId === npc.citizen.id);
      if (home) {
        const w = pxToWorld(home.start);
        npc.x = w.x;
        npc.z = w.z;
        npc.targetX = w.x;
        npc.targetZ = w.z;
        npc.rig.root.position.set(w.x, 0, w.z);
      }
    }

    const others = this.npcs.filter((n) => n.citizen.id !== activePlayerId);
    if (others.length === 0) return;

    // Prefer Azlan bin Rahman at the starting curb; otherwise the first available neighbour
    const featured =
      others.find((n) => n.citizen.displayName.toLowerCase().includes('azlan')) ??
      others[0]!;
    const curbW = pxToWorld(this.layout.featuredNeighbourPos);
    featured.stationary = true;
    featured.x = curbW.x;
    featured.z = curbW.z;
    featured.targetX = curbW.x;
    featured.targetZ = curbW.z;
    featured.heading = Math.atan2(-(this.player.x - curbW.x), -(this.player.z - curbW.z));
    featured.rig.root.position.set(curbW.x, 0, curbW.z);
    featured.rig.root.rotation.y = featured.heading;

    // Pick up to layout.plazaSlots.length other citizens with newly_helped & newly_blocked prioritized
    const pool = others.filter((n) => n !== featured);
    const newlyHelped = pool.filter((n) => n.citizen.change === 'newly_helped');
    const newlyBlocked = pool.filter((n) => n.citizen.change === 'newly_blocked');
    const rest = pool.filter((n) => n.citizen.change !== 'newly_helped' && n.citizen.change !== 'newly_blocked');
    const plazaPick: NpcEntity[] = [];
    for (let i = 0; i < this.layout.plazaSlots.length; i += 1) {
      const candidate =
        (i % 2 === 0 ? newlyHelped.shift() ?? newlyBlocked.shift() : newlyBlocked.shift() ?? newlyHelped.shift()) ??
        rest.shift();
      if (!candidate) break;
      plazaPick.push(candidate);
    }

    plazaPick.forEach((npc, index) => {
      const slot = this.layout.plazaSlots[index];
      if (!slot) return;
      const w = pxToWorld(slot);
      npc.stationary = false;
      npc.activeYard = { x: slot.x - 24, y: slot.y - 24, w: 48, h: 48 };
      npc.x = w.x;
      npc.z = w.z;
      npc.targetX = w.x;
      npc.targetZ = w.z;
      npc.wait = 1.5 + npc.random() * 2;
      npc.rig.root.position.set(w.x, 0, w.z);
    });
  }

  private buildStations(): void {
    this.route = [];
    for (const station of this.stations) {
      this.scene.remove(station.rig.root);
    }
    this.stations = [];
    this.nextStation = 0;

    const citizen = this.currentCitizen();
    if (!citizen) return;

    const journey = journeyOf(citizen, this.version);
    this.walkEnd = walkLength(journey);
    this.guideState = -1;
    // Each stop stands at the building that does its check, the n-th stop of a kind at that building's n-th counter.
    const plan = stopPlan(this.world);
    const placed = stopStations(this.layout, journey.steps.map((step) => plan.kindOf(step)));

    placed.forEach(({ point: pointPx, kind, facing }, index) => {
      const pos = pxToWorld(pointPx);
      const rig = this.markers[index] ?? createStationMarker(index + 1, this.reg);
      this.markers[index] = rig;
      rig.root.position.set(pos.x, 0, pos.z);
      this.scene.add(rig.root);
      const building = this.layout.landmarks.find((landmark) => landmark.kind === kind) ?? this.layout.landmarks[0]!;
      this.stations.push({ pointPx, pos, rig, kind, faceYaw: facing + Math.PI, sign: signFrame(building) });
    });

    this.paintStations();
    this.events.onQuestProgress(JOURNEY_QUEST, 0, this.walkEnd);
  }

  private paintStations(): void {
    const citizen = this.currentCitizen();
    const steps = citizen ? journeyOf(citizen, this.version).steps : [];
    this.stations.forEach((station, index) => {
      const state =
        index < this.nextStation
          ? 'done'
          : index === this.nextStation && index < this.walkEnd
            ? 'next'
            : index >= this.walkEnd
              ? 'unreachable'
              : 'later';
      styleStationMarker(station.rig, state, steps[index]?.result, this.reg);
    });
  }

  private applyVisuals(animate: boolean): void {
    for (const npc of this.npcs) {
      const visual = npcVisual(npc.citizen.change, this.version);
      npc.visual = visual;
      const outcome = npc.citizen.outcome[this.version];

      if (npc.rig.halo) {
        if (visual === 'celebrate') npc.rig.halo.material = this.assets.celebrateRingMat;
        else if (visual === 'distress') npc.rig.halo.material = this.assets.distressRingMat;
        else npc.rig.halo.material = this.assets.outcomeHaloMats[outcome];
      }
      if (npc.rig.alert) {
        npc.rig.alert.visible = visual === 'distress';
      }
      for (const sp of npc.rig.sparkles) {
        sp.visible = visual === 'celebrate';
      }
      if (animate && visual === 'celebrate') {
        npc.hopTimer = 2.4;
      } else if (visual !== 'celebrate') {
        npc.hopTimer = 0;
      }
    }
  }

  // ---- Main Animation Loop -----------------------------------------------------------------------------------------

  /** A paused, hidden or offscreen town needs no frames. Reset time on every return. */
  private readonly syncLoop = (): void => {
    if (this.destroyed || this.paused || !this.onScreen || document.hidden || !this.citizenId) {
      cancelAnimationFrame(this.rafId);
      worldSound.engine(null);
      this.rafId = 0;
      this.onBlur();
    } else if (!this.rafId) {
      this.lastFrameMs = performance.now();
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private readonly tick = (nowMs: number): void => {
    this.rafId = 0;
    if (this.destroyed || this.paused) return;
    // Slow frames run several short substeps, so the town keeps real-time pace on slower machines.
    const { steps, dt } = frameSubsteps((nowMs - this.lastFrameMs) / 1000);
    this.lastFrameMs = nowMs;

    for (let step = 0; step < steps; step += 1) {
      this.elapsedSec += dt;
      if (step === steps - 1) this.updateNpcs(steps * dt);
      if (this.citizenId && !this.paused) {
        this.updateCameraKeyboardOrbit(dt);
        this.updateActorMovement(dt);
      }
    }

    // The engine hums only while the officer drives and no card or menu is open; it follows the car's speed.
    worldSound.engine(this.citizenId && this.driving && !this.paused ? Math.abs(this.car.speed) / CAR_MAX_SPEED : null);
    this.updateCamera(steps * dt);
    this.camera.updateMatrixWorld();
    this.updateStationsAnimation();
    this.syncResidents();
    this.updateOverlay();
    this.renderer.render(this.scene, this.camera);
    if (!this.paused && !this.destroyed) this.rafId = requestAnimationFrame(this.tick);
  };

  private updateCameraKeyboardOrbit(dt: number): void {
    if (this.keysDown.has('q')) this.camYaw += 1.75 * dt;
    if (this.keysDown.has('c')) this.camYaw -= 1.75 * dt;
  }

  /** A guided walk visits the same real stop and opens the same card as pressing E. */
  private readonly guideToStop = (): void => {
    const target = this.stations[this.nextStation];
    if (!target || this.paused || this.driving) return;
    if (this.route.length) {
      this.route = [];
      return;
    }
    this.keysDown.clear();
    this.route = walkingRoute(this.player, target.pos, this.colliders, this.bounds);
    if (!this.route.length && this.currentInteractTarget()?.kind === 'station') this.interact();
  };

  private walkToStop(dt: number): void {
    const goal = this.route[0]!;
    const dx = goal.x - this.player.x;
    const dz = goal.z - this.player.z;
    const distance = Math.hypot(dx, dz);
    const step = Math.min(distance, PLAYER_WALK_SPEED * dt);
    const heading = Math.atan2(-dx, -dz);
    const turn = this.reducedMotion.matches ? 1 : 1 - Math.exp(-5 * dt);
    this.camYaw = lerpAngle(this.camYaw, heading, turn);
    this.player.heading = lerpAngle(this.player.heading, heading, turn);
    this.player.x += dx * step / (distance || 1);
    this.player.z += dz * step / (distance || 1);
    const strideBefore = Math.floor(this.player.walkCycle / Math.PI);
    this.player.walkCycle += step * 1.45;
    if (Math.floor(this.player.walkCycle / Math.PI) > strideBefore) worldSound.footstep();
    this.playerRig.root.position.set(this.player.x, 0, this.player.z);
    this.playerRig.root.rotation.y = this.player.heading;
    animateCharacterRig(this.playerRig, this.player.walkCycle, PLAYER_WALK_SPEED);
    if (distance <= step) this.route.shift();
    const stop = this.stations[this.nextStation]!.pos;
    if (!this.route.length || Math.hypot(stop.x - this.player.x, stop.z - this.player.z) < 2.5) {
      this.route = [];
      animateCharacterRig(this.playerRig, 0, 0);
      if (this.currentInteractTarget()?.kind === 'station') this.interact();
    }
  }

  private updateActorMovement(dt: number): void {
    if (this.route.length) return this.walkToStop(dt);
    const forward = (this.isDown('w', 'arrowup') ? 1 : 0) - (this.isDown('s', 'arrowdown') ? 1 : 0);
    const right = (this.isDown('d', 'arrowright') ? 1 : 0) - (this.isDown('a', 'arrowleft') ? 1 : 0);

    if (this.driving) {
      this.car = stepCarMovement(
        this.car,
        { throttle: forward, steer: -right },
        dt,
        this.colliders,
        this.bounds,
      );
      this.syncCarRig();
      // Keep hidden player synced to car position
      this.player.x = this.car.x;
      this.player.z = this.car.z;
      this.player.heading = this.car.heading;
      // Gently swing chase camera behind car heading when moving and not mouse-dragging
      if (!this.dragging && Math.abs(this.car.speed) > 0.6) {
        this.camYaw = lerpAngle(this.camYaw, this.car.heading, 1 - Math.exp(-3.6 * dt));
      }
      return;
    }

    const strideBefore = Math.floor(this.player.walkCycle / Math.PI);
    this.player = stepFootMovement(
      this.player,
      { forward, right },
      this.camYaw,
      dt,
      this.colliders,
      this.bounds,
    );
    this.playerRig.root.position.set(this.player.x, 0, this.player.z);
    this.playerRig.root.rotation.y = this.player.heading;
    animateCharacterRig(this.playerRig, this.player.walkCycle, this.player.speed);
    // A soft step each time a foot lands (every half walk cycle).
    if (this.player.speed > 0.3 && Math.floor(this.player.walkCycle / Math.PI) > strideBefore) worldSound.footstep();

    // Subtle camera steering assist only in third-person when walking diagonally (never fights first-person strafing)
    if (this.cameraMode === 'third' && !this.dragging && forward > 0 && right !== 0) {
      this.camYaw -= right * 0.55 * dt;
    }
  }

  private syncCarRig(): void {
    this.carRig.root.position.set(this.car.x, 0, this.car.z);
    this.carRig.root.rotation.y = this.car.heading;
    this.carRig.frontLeftPivot.rotation.y = this.car.steerAngle;
    this.carRig.frontRightPivot.rotation.y = this.car.steerAngle;
    for (const wheel of this.carRig.wheels) {
      wheel.rotation.x = -this.car.wheelSpin;
    }
  }

  private updateNpcs(dt: number): void {
    const t = this.elapsedSec;
    const actor = this.activeActorPos();
    this.nearby.length = 0;
    for (const npc of this.npcs) {
      const dx = actor.x - npc.x;
      const dz = actor.z - npc.z;
      npc.rig.root.visible = npc.id !== this.citizenId && dx * dx + dz * dz < 85 * 85;
      if (!npc.rig.root.visible) continue;
      this.nearby.push(npc);

      let moveSpeed = 0;
      if (!this.paused && !npc.stationary) {
        if (npc.wait > 0) {
          npc.wait -= dt;
        } else {
          const dx = npc.targetX - npc.x;
          const dz = npc.targetZ - npc.z;
          const gap = Math.hypot(dx, dz);
          if (gap < 0.25) {
            npc.wait = 1.4 + npc.random() * 2.8;
            const nextPx: Point = {
              x: npc.activeYard.x + npc.random() * npc.activeYard.w,
              y: npc.activeYard.y + npc.random() * npc.activeYard.h,
            };
            const nextW = pxToWorld(nextPx);
            npc.targetX = nextW.x;
            npc.targetZ = nextW.z;
          } else {
            const step = Math.min(gap, npc.speed * dt);
            npc.x += (dx / gap) * step;
            npc.z += (dz / gap) * step;
            npc.heading = lerpAngle(npc.heading, Math.atan2(-dx, -dz), 1 - Math.exp(-8 * dt));
            moveSpeed = npc.speed;
            npc.walkCycle += moveSpeed * dt * 1.6;
          }
        }
      }

      // Live celebration hops & rising golden/emerald sparkles for newly helped citizens
      let hop = 0;
      if (npc.visual === 'celebrate') {
        if (npc.hopTimer > 0) npc.hopTimer = Math.max(0, npc.hopTimer - dt);
        const bounceAmp = npc.hopTimer > 0 ? 0.42 : 0.14;
        hop = Math.abs(Math.sin(t * 6.5 + npc.sparklePhase)) * bounceAmp;
        npc.rig.sparkles.forEach((sp, i) => {
          const cycle = (t * 0.9 + npc.sparklePhase + i * 0.25) % 1;
          const angle = t * 2.4 + i * (Math.PI / 2);
          sp.position.set(Math.cos(angle) * 0.55, 0.7 + cycle * 1.9, Math.sin(angle) * 0.55);
          sp.rotation.y = t * 4;
          const s = Math.sin(cycle * Math.PI);
          sp.scale.setScalar(0.35 + s * 0.95);
        });
        if (npc.rig.halo) {
          const s = 1.0 + 0.16 * Math.sin(t * 4.5 + npc.sparklePhase);
          npc.rig.halo.scale.setScalar(s);
        }
      } else if (npc.visual === 'distress') {
        if (npc.rig.alert) {
          npc.rig.alert.position.y = 2.45 + Math.sin(t * 5.2 + npc.sparklePhase) * 0.14;
          npc.rig.alert.rotation.y = t * 2.8;
          const pulse = 0.92 + 0.18 * Math.sin(t * 6.0);
          npc.rig.alert.scale.setScalar(pulse);
        }
        if (npc.rig.halo) {
          const s = 1.05 + 0.18 * Math.sin(t * 5.5 + npc.sparklePhase);
          npc.rig.halo.scale.setScalar(s);
        }
      } else if (npc.rig.halo) {
        npc.rig.halo.scale.setScalar(1);
      }

      npc.rig.root.position.set(npc.x, 0, npc.z);
      npc.rig.root.rotation.y = npc.heading;
      animateCharacterRig(npc.rig, npc.walkCycle, moveSpeed, hop);
    }
  }

  private updateStationsAnimation(): void {
    const t = this.reducedMotion.matches ? 0 : this.elapsedSec;
    const next = this.stations[this.nextStation];
    const actor = this.activeActorPos();
    const goal = this.route[0] ?? next?.pos;
    this.arrows.visible = false;
    if (goal && this.nextStation < this.walkEnd && !this.paused) {
      const dx = goal.x - actor.x;
      const dz = goal.z - actor.z;
      const distance = Math.hypot(dx, dz);
      // Leave enough road between the actor and the arrows to clear their silhouette.
      const ahead = this.cameraMode === 'first' ? 3.2 : this.driving ? 5 : 6.6;
      if (distance > ahead + 4) {
        const lead = ahead + Math.sin(t * 2.8) * 0.12;
        this.arrows.visible = true;
        this.arrows.position.set(actor.x + dx * lead / distance, 0.08, actor.z + dz * lead / distance);
        this.arrows.rotation.y = Math.atan2(-dx, -dz);
      }
    }
    this.stations.forEach((station, index) => {
      const isNext = index === this.nextStation && index < this.walkEnd;
      const camDist = Math.hypot(this.camera.position.x - station.pos.x, this.camera.position.z - station.pos.z);
      // Fade the overhead badge, ring and beam as the camera reaches the stop, so they never fill the view up close.
      const farFade = clamp((camDist - 4.2) / 3.8, 0, 1);
      const shown = farFade > 0.05;

      if (isNext) {
        station.rig.floatingRing.quaternion.copy(this.camera.quaternion);
        const bob = 3.1 + Math.sin(t * 2.3) * 0.12;
        station.rig.floatingRing.position.y = bob;
        station.rig.badge.position.y = bob;
        station.rig.beam.visible = shown;
        station.rig.floatingRing.visible = shown;
        station.rig.badge.visible = shown;
        station.rig.beamMat.opacity = (0.24 + 0.10 * Math.sin(t * 3.2)) * farFade;
        station.rig.badgeMat.opacity = station.rig.badgeOpacity * farFade;
        const ringPulse = 1.0 + 0.08 * Math.sin(t * 3.6);
        station.rig.groundRing.scale.setScalar(ringPulse);
      } else {
        station.rig.badge.position.y = 2.8;
        station.rig.badge.visible = shown;
        // Keep each state's own strength (done, later, unreachable) and only fade it near the camera.
        station.rig.badgeMat.opacity = station.rig.badgeOpacity * farFade;
        station.rig.groundRing.scale.setScalar(1);
      }
    });
  }

  private activeCameraPose() {
    const actor = this.activeActorPos();
    if (this.cameraMode === 'first') {
      return computeFirstPersonCamera(actor, this.camYaw, this.fpPitch, this.driving, this.car.heading);
    }
    return computeChaseCamera(actor, this.camYaw, this.camPitch, this.driving);
  }

  private syncPlayerVisibility(): void {
    this.playerRig.root.visible = Boolean(this.citizenId) && !this.driving && this.cameraMode === 'third';
  }

  private syncCameraFov(): void {
    const nextFov = this.cameraMode === 'first'
      ? (this.driving ? 62 : 60)
      : (this.driving ? 54 : 52);
    if (this.camera.fov !== nextFov) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private toggleCameraMode(): void {
    if (!this.citizenId) return;
    this.cameraMode = this.cameraMode === 'first' ? 'third' : 'first';
    this.syncPlayerVisibility();
    this.syncCameraFov();
    this.snapCameraBehindActor();
    this.updateOverlay();
  }

  private snapCameraBehindActor(): void {
    const pose = this.activeCameraPose();
    this.camCurrentPos.set(pose.position.x, pose.position.y, pose.position.z);
    this.camCurrentLook.set(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);
  }

  private updateCamera(dt: number): void {
    let targetPos: { x: number; y: number; z: number };
    let targetLook: { x: number; y: number; z: number };
    let snap = false;

    if (this.focusTarget && this.elapsedSec < this.focusTarget.until) {
      const ft = this.focusTarget;
      targetPos = { x: ft.x + 5.5, y: 5.5, z: ft.z + 6.5 };
      targetLook = { x: ft.x, y: 1.5, z: ft.z };
    } else {
      this.focusTarget = null;
      const pose = this.activeCameraPose();
      targetPos = pose.position;
      targetLook = pose.lookAt;
      // First-person tracks position crisply without spring lag so movement feels direct and nausea-free
      snap = this.cameraMode === 'first';
    }

    if (snap) {
      this.camCurrentPos.set(targetPos.x, targetPos.y, targetPos.z);
      this.camCurrentLook.set(targetLook.x, targetLook.y, targetLook.z);
    } else {
      const alpha = 1 - Math.exp(-8.5 * dt);
      this.camGoalPos.set(targetPos.x, targetPos.y, targetPos.z);
      this.camGoalLook.set(targetLook.x, targetLook.y, targetLook.z);
      this.camCurrentPos.lerp(this.camGoalPos, alpha);
      this.camCurrentLook.lerp(this.camGoalLook, alpha);
    }
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);
  }

  // ---- Interactions (E, F, T) --------------------------------------------------------------------------------------

  private activeActorPos(): Vec2 {
    return this.driving ? this.car : this.player;
  }

  private currentInteractTarget() {
    if (!this.citizenId) return null;
    const nextStation = this.nextStation < this.walkEnd ? this.stations[this.nextStation] : undefined;
    return selectInteractTarget(
      this.activeActorPos(),
      nextStation ? nextStation.pos : null,
      this.nextStation,
      this.nearby,
      this.driving ? CAR_STATION_RADIUS : STATION_RADIUS,
    );
  }

  private interact(): void {
    const target = this.currentInteractTarget();
    if (!target) return;

    if (target.kind === 'station') {
      this.nextStation = target.index + 1;
      this.setPaused(true);
      this.paintStations();
      // Wide enough, the view slides left so the building stands in the part of the town the card leaves open.
      if (this.width >= 640 && this.cameraMode === 'third') {
        this.cardView = true;
        this.camera.setViewOffset(this.width, this.height, CARD_COVER_PX / 2, 0, this.width, this.height);
      }
      this.cardStop = this.stations[target.index] ?? null;
      this.faceStop(this.cardStop);
      this.updateStationsAnimation();
      this.renderer.render(this.scene, this.camera);
      this.events.onQuestProgress(JOURNEY_QUEST, this.nextStation, this.walkEnd);
      return;
    }

    const npc = this.npcs.find((n) => n.citizen.id === target.citizenId);
    if (!npc) return;
    npc.wait = 4.5;
    const actor = this.activeActorPos();
    npc.heading = Math.atan2(-(actor.x - npc.x), -(actor.z - npc.z));
    npc.rig.root.rotation.y = npc.heading;
    this.setPaused(true);
    this.events.onTalk(npc.citizen.id);
  }

  /**
   * Turns to face a stop's building while its card is open. On foot the citizen steps onto the stop's ring. In third
   * person the camera stands square in front of the building, far enough back that its sign and the stop fit in the
   * part of the view the card leaves open, and never behind a wall or tree.
   */
  private faceStop(station: StationEntity | null | undefined): void {
    if (!station) return;
    this.camYaw = station.faceYaw;
    if (!this.driving) {
      this.player.x = station.pos.x;
      this.player.z = station.pos.z;
      this.player.heading = station.faceYaw;
      this.playerRig.root.position.set(station.pos.x, 0, station.pos.z);
      this.playerRig.root.rotation.y = station.faceYaw;
    }
    if (this.cameraMode === 'first') {
      this.fpPitch = -0.2;
      this.snapCameraBehindActor();
      return;
    }
    const lens = {
      fov: this.camera.fov,
      aspect: this.width / this.height,
      free: this.cardView ? (this.width - CARD_COVER_PX) / this.width : 1,
    };
    const pose = computeStopCamera(station.sign, station.pos, station.faceYaw, lens, this.walls, this.bounds, this.colliders);
    this.camCurrentPos.set(pose.position.x, pose.position.y, pose.position.z);
    this.camCurrentLook.set(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);
    this.camera.updateMatrixWorld();
  }

  private toggleCar(): void {
    if (!this.citizenId) return;
    if (this.driving) {
      const exitPos = findCarExitPosition(this.car, this.colliders, this.bounds);
      this.driving = false;
      this.car.speed = 0;
      worldSound.door();
      this.player.x = exitPos.x;
      this.player.z = exitPos.z;
      this.player.heading = this.car.heading;
      this.player.speed = 0;
      this.playerRig.root.position.set(this.player.x, 0, this.player.z);
      this.playerRig.root.rotation.y = this.player.heading;
      this.syncPlayerVisibility();
      this.syncCameraFov();
      this.snapCameraBehindActor();
      this.updateOverlay();
      return;
    }

    if (!isNearCar(this.player, this.car)) return;
    this.driving = true;
    this.player.speed = 0;
    worldSound.door();
    this.syncPlayerVisibility();
    this.camYaw = this.car.heading;
    this.syncCameraFov();
    this.snapCameraBehindActor();
    this.updateOverlay();
  }

  // ---- Projected Crisp HTML Overlay Pills --------------------------------------------------------------------------

  private buildOverlay(): {
    overlay: HTMLDivElement;
    interactPill: HTMLButtonElement;
    interactLabel: HTMLSpanElement;
    carPill: HTMLButtonElement;
    carLabel: HTMLSpanElement;
    viewPill: HTMLDivElement;
    viewLabel: HTMLSpanElement;
    controlsHint: HTMLDivElement;
  } {
    const overlay = document.createElement('div');
    overlay.style.cssText =
      'position:absolute;inset:0;pointer-events:none;overflow:hidden;user-select:none;font-family:inherit;';

    const makePill = (keyText: string, testId: string) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.addEventListener('click', keyText === 'E' ? this.onInteract : this.onCar);
      pill.dataset.testid = testId;
      pill.style.cssText =
        'position:absolute;pointer-events:auto;cursor:pointer;display:none;align-items:center;gap:8px;padding:6px 12px 6px 8px;border-radius:8px;' +
        'background:rgba(21,32,46,0.92);color:#FFFFFF;font-size:13px;font-weight:600;line-height:1.2;' +
        'border:1px solid rgba(255,255,255,0.22);box-shadow:0 6px 18px rgba(15,23,42,0.28);' +
        'transform:translate(-50%,-100%);white-space:nowrap;';

      const cap = document.createElement('span');
      cap.textContent = keyText;
      cap.style.cssText =
        'display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 5px;' +
        'border-radius:5px;background:#FFD34D;color:#15202E;font-size:12px;font-weight:800;';

      const label = document.createElement('span');
      pill.appendChild(cap);
      pill.appendChild(label);
      overlay.appendChild(pill);
      return { pill, label };
    };

    const interact = makePill('E', 'world-prompt-interact');
    const car = makePill('F', 'world-prompt-car');

    // Bottom-right read-only view indicator ("First-person · V" / "Third-person · V")
    const viewPill = document.createElement('div');
    viewPill.dataset.testid = 'world-camera-mode';
    viewPill.style.cssText =
      'position:absolute;right:12px;bottom:12px;display:none;align-items:center;gap:6px;padding:5px 10px;' +
      'border-radius:999px;background:rgba(21,32,46,0.88);color:#F4F6F9;font-size:12px;font-weight:600;' +
      'border:1px solid rgba(255,255,255,0.18);box-shadow:0 4px 12px rgba(15,23,42,0.22);white-space:nowrap;';
    const viewLabel = document.createElement('span');
    viewLabel.textContent = 'Third-person';
    const viewKey = document.createElement('span');
    viewKey.textContent = 'V';
    viewKey.style.cssText =
      'display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 4px;' +
      'border-radius:4px;background:#FFD34D;color:#15202E;font-size:11px;font-weight:800;';
    viewPill.appendChild(viewLabel);
    viewPill.appendChild(viewKey);
    overlay.appendChild(viewPill);

    const controlsHint = document.createElement('div');
    controlsHint.dataset.testid = 'world-controls-hint';
    controlsHint.style.cssText =
      'position:absolute;left:12px;top:12px;display:none;' +
      'padding:5px 12px;border-radius:999px;background:rgba(21,32,46,0.82);color:#F4F6F9;' +
      'font-size:12px;font-weight:500;letter-spacing:0.01em;border:1px solid rgba(255,255,255,0.16);' +
      'white-space:nowrap;box-shadow:0 4px 12px rgba(15,23,42,0.22);';
    overlay.appendChild(controlsHint);

    return {
      overlay,
      interactPill: interact.pill,
      interactLabel: interact.label,
      carPill: car.pill,
      carLabel: car.label,
      viewPill,
      viewLabel,
      controlsHint,
    };
  }

  private readonly onInteract = () => { if (!this.paused) this.interact(); };
  private readonly onCar = () => { if (!this.paused) this.toggleCar(); };

  private projectToScreen(x: number, y: number, z: number): { left: number; top: number; visible: boolean } {
    const w = this.width;
    const h = this.height;
    if (w < 2 || h < 2) return { left: 0, top: 0, visible: false };
    this.projVec.set(x, y, z).project(this.camera);
    if (this.projVec.z > 1) return { left: 0, top: 0, visible: false };
    const sx = (this.projVec.x * 0.5 + 0.5) * w;
    const sy = (-this.projVec.y * 0.5 + 0.5) * h;
    return {
      left: clamp(sx, 96, Math.max(96, w - 96)),
      top: clamp(sy, 52, Math.max(52, h - 54)),
      visible: true,
    };
  }

  private updateOverlay(): void {
    const active = Boolean(this.citizenId) && !this.paused;
    const lang: Lang = this.container.closest('[lang]')?.getAttribute('lang') === 'ms' ? 'ms' : 'en';
    const words = placeholderStrings[lang];
    const place = placeName(this.stations[this.nextStation]?.kind, lang);
    const hidden = !active || this.driving || this.nextStation >= this.walkEnd;
    if (this.guide.hidden !== hidden) this.guide.hidden = hidden;
    const state = this.nextStation * 4 + (this.route.length ? 2 : 0) + (words === placeholderStrings.ms ? 1 : 0);
    if (!hidden && this.guideState !== state) {
      this.guideState = state;
      const label = this.route.length ? words['guide.stop'] : fillText(words['guide.walk'], {
        place: fillText(place, { n: this.nextStation + 1 }),
      });
      if (this.guide.textContent !== label) this.guide.textContent = label;
    }
    if (this.controlsHint.textContent !== words['guide.keys']) this.controlsHint.textContent = words['guide.keys'];
    this.controlsHint.style.display = active && this.width > 520 ? 'block' : 'none';
    this.viewPill.style.display = active && this.width > 570 ? 'inline-flex' : 'none';
    const view = words[this.cameraMode === 'first' ? 'guide.first' : 'guide.third'];
    if (this.viewLabel.textContent !== view) this.viewLabel.textContent = view;
    if (!active) {
      this.interactPill.style.display = 'none';
      this.carPill.style.display = 'none';
      return;
    }

    // 1. Interact prompt ([E] Stop label or Citizen name)
    const target = this.route.length ? null : this.currentInteractTarget();
    if (target?.kind === 'station') {
      const station = this.stations[target.index];
      if (station) {
        const label = `${target.index + 1} · ${fillText(placeName(station.kind, lang), { n: target.index + 1 })}`;
        if (this.interactLabel.textContent !== label) this.interactLabel.textContent = label;
        const screen = this.projectToScreen(station.pos.x, 4.3, station.pos.z);
        if (screen.visible) {
          this.interactPill.style.left = `${screen.left}px`;
          this.interactPill.style.top = `${screen.top}px`;
          this.interactPill.style.display = 'inline-flex';
        } else {
          this.interactPill.style.display = 'none';
        }
      }
    } else if (target?.kind === 'citizen') {
      const npc = this.npcs.find((n) => n.citizen.id === target.citizenId);
      if (npc) {
        if (this.interactLabel.textContent !== npc.citizen.displayName) this.interactLabel.textContent = npc.citizen.displayName;
        const screen = this.projectToScreen(npc.x, 2.5, npc.z);
        if (screen.visible) {
          this.interactPill.style.left = `${screen.left}px`;
          this.interactPill.style.top = `${screen.top}px`;
          this.interactPill.style.display = 'inline-flex';
        } else {
          this.interactPill.style.display = 'none';
        }
      }
    } else {
      this.interactPill.style.display = 'none';
    }

    // 2. Car prompt ([F] Drive car / [F] Exit car)
    if (this.driving) {
      if (this.carLabel.textContent !== words['guide.exit']) this.carLabel.textContent = words['guide.exit'];
      this.carPill.style.left = '50%';
      this.carPill.style.top = `${Math.max(64, this.height - 48)}px`;
      this.carPill.style.display = 'inline-flex';
    } else if (!this.route.length && this.width >= 480 && isNearCar(this.player, this.car)) {
      if (this.carLabel.textContent !== words['guide.drive']) this.carLabel.textContent = words['guide.drive'];
      const screen = this.projectToScreen(this.car.x, 2.35, this.car.z);
      if (screen.visible) {
        this.carPill.style.left = `${screen.left}px`;
        this.carPill.style.top = `${screen.top}px`;
        this.carPill.style.display = 'inline-flex';
      } else {
        this.carPill.style.display = 'none';
      }
    } else {
      this.carPill.style.display = 'none';
    }
  }

  // ---- Input & Resize Listeners ------------------------------------------------------------------------------------

  private handleResize(): void {
    if (this.destroyed || !this.container.isConnected) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.floor(rect.width);
    const h = Math.floor(rect.height);
    // Guard against 0x0 or 1x1 frames during mount/unmount or fullscreen transitions
    if (w < 2 || h < 2) return;
    if (this.width === w && this.height === h) return;
    this.width = w;
    this.height = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.cardStop) {
      // A stop's card is open: keep its building framed beside the card at the new size.
      this.cardView = w >= 640 && this.cameraMode === 'third';
      if (this.cardView) this.camera.setViewOffset(w, h, CARD_COVER_PX / 2, 0, w, h);
      else this.camera.clearViewOffset();
      this.faceStop(this.cardStop);
    }
    this.renderer.render(this.scene, this.camera);
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || this.paused || event.ctrlKey || event.altKey || event.metaKey || isTyping(event.target)) return;
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      event.preventDefault();
    }
    if (['w', 'a', 's', 'd', 'q', 'c', 'e', 'f'].includes(key) || key.startsWith('arrow')) this.route = [];
    this.keysDown.add(key);
    if (event.repeat) return;

    if (key === 'e') {
      event.preventDefault();
      this.interact();
    } else if (key === 'f') {
      event.preventDefault();
      this.toggleCar();
    } else if (key === 'v') {
      event.preventDefault();
      this.toggleCameraMode();
    } else if (key === 't' && this.world.hasAmendment) {
      event.preventDefault();
      const next: PolicyVersion = this.version === 'original' ? 'amended' : 'original';
      this.setVersion(next);
      this.events.onToggle(next);
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keysDown.delete(event.key.toLowerCase());
  };

  private readonly onBlur = (): void => {
    this.keysDown.clear();
    this.dragging = false;
    this.dragPointerId = null;
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 && event.button !== 2) return;
    this.container.focus({ preventScroll: true });
    if (this.paused) return;
    this.dragging = true;
    this.dragPointerId = event.pointerId;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    this.renderer.domElement.setPointerCapture(event.pointerId);
    this.renderer.domElement.style.cursor = 'grabbing';
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.dragging || event.pointerId !== this.dragPointerId) return;
    const dx = event.clientX - this.lastPointerX;
    const dy = event.clientY - this.lastPointerY;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    this.camYaw -= dx * 0.0065;
    if (this.cameraMode === 'first') {
      this.fpPitch = clamp(this.fpPitch + dy * 0.0045, FP_MIN_PITCH, FP_MAX_PITCH);
    } else {
      this.camPitch = clamp(this.camPitch + dy * 0.0045, CAM_MIN_PITCH, CAM_MAX_PITCH);
    }
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.dragPointerId) return;
    this.dragging = false;
    this.dragPointerId = null;
    if (this.renderer.domElement.hasPointerCapture(event.pointerId)) {
      this.renderer.domElement.releasePointerCapture(event.pointerId);
    }
    this.renderer.domElement.style.cursor = 'grab';
  };

  private readonly onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault();
  };

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.syncLoop);
    this.guide.addEventListener('click', this.guideToStop);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
  }

  private unbindEvents(): void {
    const canvas = this.renderer.domElement;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.syncLoop);
    this.guide.removeEventListener('click', this.guideToStop);
    this.interactPill.removeEventListener('click', this.onInteract);
    this.carPill.removeEventListener('click', this.onCar);
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerUp);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
  }

  private isDown(...keys: string[]): boolean {
    return keys.some((k) => this.keysDown.has(k));
  }

  private currentCitizen(): WorldCitizen | undefined {
    return this.world.citizens.find((citizen) => citizen.id === this.citizenId);
  }
}

/** True when a key press is meant for a text field, not the 3D town. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}
