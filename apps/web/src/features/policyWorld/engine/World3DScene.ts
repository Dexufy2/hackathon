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
import { BLOCK_H, stopStations, TILE, type LandmarkKind, type Point, type Rect, type WorldLayout } from './layout';
import { changedStopInfo, placeKey, stepDiffBadge, STOP_KINDS, stopPlan, type ChangedStopInfo, type StepDiffBadge, type StopKind, type StopPlan } from './stops';
import { residentVisual, type NpcVisual } from './npcVisual';
import {
  buildColliders,
  CAM_DEFAULT_PITCH,
  CAM_MAX_PITCH,
  CAM_MIN_PITCH,
  CAR_MAX_SPEED,
  CAR_STATION_RADIUS,
  CAR_BODY_RADIUS,
  clamp,
  clipCameraArm,
  computeChaseCamera,
  computeFirstPersonCamera,
  computeOverviewCamera,
  computeShowcaseCamera,
  computeStopCamera,
  signFrame,
  type SignFrame,
  findCarExitPosition,
  FP_DEFAULT_PITCH,
  FP_MAX_PITCH,
  FP_MIN_PITCH,
  frameSubsteps,
  isNearCar,
  isNearCarDoor,
  lerpAngle,
  PLAYER_WALK_SPEED,
  pointToSegmentDistSq,
  pushClearOfCar,
  resolveCircleCollisions,
  pxToWorld,
  selectInteractTarget,
  STATION_RADIUS,
  stepCarMovement,
  stepFootMovement,
  worldBounds,
  worldToPx,
  WORLD_SCALE,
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
  updatePolicyBuildingRig,
  type CarRig,
  type CharacterRig,
  type PolicyBuildingRig,
  type SharedAssets,
  type StationMarkerRig,
  type TreeNode,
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
  /** Policy-difference badge for this stop (amber "?" / red "!" under original, emerald "✓" under amended). */
  diffBadge: StepDiffBadge;
}

interface QueueSlot {
  npc: NpcEntity;
  queuePos: Vec2;
  queueFacing: number;
  disperseYard: Rect;
}

interface CameraTransition {
  startSec: number;
  duration: number;
  fromPos: THREE.Vector3;
  fromLook: THREE.Vector3;
  targetPos: THREE.Vector3;
  targetLook: THREE.Vector3;
  /** If true, returns to live player camera at the end of the hold (used for 1.4s policy showcase pan). */
  returnToPlayer: boolean;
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
  private readonly plan: StopPlan;
  private readonly changedInfo: ChangedStopInfo | null;
  private readonly policyBuilding: PolicyBuildingRig | null;
  private readonly dynamicTrees: TreeNode[];
  private readonly plazaCenter: Vec2;
  private readonly npcs: NpcEntity[] = [];
  private queueSlots: QueueSlot[] = [];
  private stations: StationEntity[] = [];
  private readonly markers: StationMarkerRig[] = [];
  private readonly syncResidents: (dimmed?: ReadonlySet<THREE.Object3D>) => void;
  /** Residents the policy on show newly blocks: drawn greyed out, as the people it newly helps celebrate. */
  private readonly dimmed = new Set<THREE.Object3D>();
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
  private camTransition: CameraTransition | null = null;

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

    // Software WebGL (SwiftShader in headless Chrome, llvmpipe on a VM) draws every pixel on the CPU: there the town
    // skips multisampling and renders at a lower resolution, which keeps it near 30 fps at 1440 x 900.
    const software = isSoftwareRenderer();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !software,
      powerPreference: 'default',
      alpha: false,
    });
    this.width = initW;
    this.height = initH;
    this.renderer.setPixelRatio(software ? SOFTWARE_PIXEL_RATIO : Math.min(window.devicePixelRatio || 1, 1.5));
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
    const civicBlock = layout.blocks.find((b) => b.kind === 'civic');
    this.plazaCenter = civicBlock
      ? {
          x: (civicBlock.rect.x + civicBlock.rect.w / 2) * WORLD_SCALE,
          z: (civicBlock.rect.y + civicBlock.rect.h / 2) * WORLD_SCALE,
        }
      : { x: spawnW.x, z: spawnW.z - (BLOCK_H * 0.25) * TILE * WORLD_SCALE };
    this.plan = stopPlan(world);
    this.changedInfo = changedStopInfo(world, this.plan);

    buildSkyAndLighting(this.scene, this.reg, spawnW);
    buildGround(this.scene, layout, this.reg);
    this.policyBuilding = buildLandmarks(this.scene, layout, buildingSigns(), this.reg, this.changedInfo?.kind ?? null);
    buildHouses(this.scene, layout.houses, this.reg);
    this.dynamicTrees = buildTreesAndLamps(this.scene, layout.trees, layout.lamps, this.assets, this.reg, layout.landmarks);
    dressPlaza(this.scene, spawnW, this.reg, this.colliders);
    batchTown(this.scene, this.reg);
    this.syncPolicyBuildingTarget(true);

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

    // Townspeople — populate the civic plaza and counter queue immediately so the establishing fly-over feels alive!
    this.buildNpcs();
    this.assignCivicNpcs('');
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
    this.guide.className = 'pointer-events-auto absolute bottom-12 left-1/2 -translate-x-1/2 rounded-control border border-white bg-signboard px-4 py-2.5 text-table font-semibold text-white shadow-overlay hover:bg-signboard-hover focus-visible:outline-4 focus-visible:outline-rail-focus';
    this.guide.style.maxWidth = '94%';
    this.guide.style.width = 'max-content';
    this.guide.hidden = true;
    this.overlay.appendChild(this.guide);
    container.appendChild(this.overlay);

    // Frame the sunlit Malaysian civic plaza from an elevated establishing fly-over on initial load
    const overview = computeOverviewCamera(this.plazaCenter, 0, this.reducedMotion.matches);
    this.camCurrentPos.set(overview.position.x, overview.position.y, overview.position.z);
    this.camCurrentLook.set(overview.lookAt.x, overview.lookAt.y, overview.lookAt.z);
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);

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
    this.syncLoop();
  }

  // ---- Public WorldEngine API --------------------------------------------------------------------------------------

  startJourney(citizenId: string, version: PolicyVersion): void {
    const citizen = this.world.citizens.find((c) => c.id === citizenId);
    if (!citizen) return;

    const comingFromOverview = this.citizenId === null;
    const prevCamPos = this.camera.position.clone();
    const prevCamLook = this.camCurrentLook.clone();

    this.citizenId = citizenId;
    this.version = version;
    this.driving = false;
    this.focusTarget = null;
    this.camTransition = null;
    this.keysDown.clear();
    this.restoreDynamicTrees();

    // Reset player at the civic promenade facing straight North (-Z) toward Stop 1 (Grand Hall)
    const spawnW = pxToWorld(this.layout.spawn);
    this.player = { x: spawnW.x, z: spawnW.z, heading: 0, speed: 0, walkCycle: 0 };
    this.syncPlayerVisibility();
    this.playerRig.root.position.set(this.player.x, 0, this.player.z);
    this.playerRig.root.rotation.y = 0;

    // Reset civic car cleanly at the right curb facing North (-Z)
    const carW = pxToWorld(this.layout.carSpawn);
    this.car = { x: carW.x, z: carW.z, heading: this.layout.carSpawn.angle, speed: 0, steerAngle: 0, wheelSpin: 0 };
    this.syncCarRig();

    // Place featured neighbour (Azlan bin Rahman), counter waiting queue, and plaza townsfolk
    this.assignCivicNpcs(citizenId);
    this.syncPolicyBuildingTarget(true);
    this.syncPolicyQueue(true);

    // Rebuild numbered 3D waypoint beacons for this citizen's journey
    this.buildStations();
    this.applyVisuals(false);

    // Orient camera straight down the avenue toward Stop 1; smoothly descend from the establishing fly-over on first pick!
    const first = this.stations[0];
    const toFirst = first ? Math.atan2(-(first.pos.x - spawnW.x), -(first.pos.z - spawnW.z)) : 0;
    this.player.heading = Math.abs(toFirst) < 0.02 ? 0 : toFirst;
    this.playerRig.root.rotation.y = this.player.heading;
    this.camYaw = this.player.heading;
    this.camPitch = CAM_DEFAULT_PITCH;
    this.fpPitch = FP_DEFAULT_PITCH;
    this.syncCameraFov();

    if (comingFromOverview && !this.reducedMotion.matches && this.cameraMode === 'third') {
      const target = this.activeCameraPose();
      this.camTransition = {
        startSec: this.elapsedSec,
        duration: 0.95,
        fromPos: prevCamPos,
        fromLook: prevCamLook,
        targetPos: new THREE.Vector3(target.position.x, target.position.y, target.position.z),
        targetLook: new THREE.Vector3(target.lookAt.x, target.lookAt.y, target.lookAt.z),
        returnToPlayer: false,
      };
    } else {
      this.snapCameraBehindActor();
    }
    this.updateOverlay();
    this.syncLoop();
  }

  setVersion(version: PolicyVersion): void {
    if (version === this.version) return;
    this.version = version;
    this.syncPolicyBuildingTarget(false);
    this.syncPolicyQueue(false);
    if (this.citizenId) {
      this.buildStations();
      this.applyVisuals(true);
      // 1.4 s showcase pan toward the changed building so pressing T right at spawn (or anywhere) visibly reveals the shutter & queue reacting!
      if (this.policyBuilding && !this.reducedMotion.matches && !this.paused) {
        const showcase = computeShowcaseCamera(
          signFrame(this.policyBuilding.landmark),
          this.policyBuilding.landmark.facing,
        );
        this.camTransition = {
          startSec: this.elapsedSec,
          duration: 1.4,
          fromPos: this.camera.position.clone(),
          fromLook: this.camCurrentLook.clone(),
          targetPos: new THREE.Vector3(showcase.position.x, showcase.position.y, showcase.position.z),
          targetLook: new THREE.Vector3(showcase.lookAt.x, showcase.lookAt.y, showcase.lookAt.z),
          returnToPlayer: true,
        };
      }
    } else {
      this.applyVisuals(true);
    }
    this.updateOverlay();
    this.renderer.render(this.scene, this.camera);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused && this.cardView) {
      this.camera.clearViewOffset();
      this.cardView = false;
    }
    if (!paused) {
      const leavingCard = this.cardStop !== null;
      this.cardStop = null;
      this.restoreDynamicTrees();
      this.updateStationsAnimation();
      // A stop card is framed from outside even in first person; on Continue the view goes back behind the eyes.
      if (leavingCard && this.cameraMode === 'first') {
        this.fpPitch = FP_DEFAULT_PITCH;
        this.syncPlayerVisibility();
        this.snapCameraBehindActor();
      }
    }
    if (paused) {
      this.keysDown.clear();
      this.camTransition = null;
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

    // Pick up to 3 residents to form a visible waiting queue outside the changed building under the closed state,
    // and up to layout.plazaSlots.length other residents to stroll the sunny central Civic Plaza so T visibly shifts the plaza!
    this.queueSlots = [];
    const pool = others.filter((n) => n !== featured);
    const newlyHelped = pool.filter((n) => n.citizen.change === 'newly_helped');
    const newlyBlocked = pool.filter((n) => n.citizen.change === 'newly_blocked');
    const changedOther = pool.filter((n) => n.citizen.change === 'changed_other');
    const rest = pool.filter(
      (n) => n.citizen.change !== 'newly_helped' && n.citizen.change !== 'newly_blocked' && n.citizen.change !== 'changed_other',
    );
    const priorityPool = [...newlyHelped, ...newlyBlocked, ...changedOther, ...rest];
    const used = new Set<NpcEntity>();

    if (this.policyBuilding) {
      const lm = this.policyBuilding.landmark;
      const front = signFrame(lm);
      const outX = -Math.sin(lm.facing);
      const outZ = -Math.cos(lm.facing);
      const alongX = Math.cos(lm.facing);
      const alongZ = -Math.sin(lm.facing);
      const faceBuilding = lm.facing + Math.PI;
      // Three staggered waiting spots beside the counter (never blocking the main counter beacon at along = 0)
      const queueOffsets: [number, number][] = [
        [2.9, -2.3],
        [4.1, -2.7],
        [5.2, -2.0],
      ];
      for (const [outDist, sideDist] of queueOffsets) {
        const candidate = priorityPool.find((c) => !used.has(c));
        if (!candidate) break;
        used.add(candidate);
        const qx = front.x + outX * outDist + alongX * sideDist;
        const qz = front.z + outZ * outDist + alongZ * sideDist;
        // Disperse area slightly further out into the open plaza when the counter opens
        const disperseCenterPx = worldToPx({ x: qx + outX * 3.8, z: qz + outZ * 3.8 });
        this.queueSlots.push({
          npc: candidate,
          queuePos: { x: qx, z: qz },
          queueFacing: faceBuilding,
          disperseYard: { x: disperseCenterPx.x - 28, y: disperseCenterPx.y - 28, w: 56, h: 56 },
        });
      }
      this.syncPolicyQueue(true);
    }

    const plazaPick: NpcEntity[] = [];
    for (let i = 0; i < this.layout.plazaSlots.length; i += 1) {
      const candidate = priorityPool.find((c) => !used.has(c));
      if (!candidate) break;
      used.add(candidate);
      plazaPick.push(candidate);
    }

    plazaPick.forEach((npc, index) => {
      const slot = this.layout.plazaSlots[index];
      if (!slot) return;
      const w = pxToWorld(slot);
      npc.stationary = false;
      // Gentle plaza strolling zone keeping clear of the central spawn-to-Stop-1 corridor
      npc.activeYard = { x: slot.x - 32, y: slot.y - 28, w: 64, h: 56 };
      npc.x = w.x;
      npc.z = w.z;
      npc.targetX = w.x;
      npc.targetZ = w.z;
      npc.wait = 0.8 + npc.random() * 1.8;
      npc.speed = 1.15 + npc.random() * 0.65;
      npc.rig.root.position.set(w.x, 0, w.z);
    });
  }

  /** Syncs the changed building's target shutter state (closed under app-only original, open under counter amended). */
  private syncPolicyBuildingTarget(immediate: boolean): void {
    if (!this.policyBuilding || !this.changedInfo) return;
    const isOpen = this.changedInfo.direction === 'opened'
      ? this.version === 'amended'
      : this.version === 'original';
    this.policyBuilding.targetOpen = isOpen ? 1 : 0;
    updatePolicyBuildingRig(this.policyBuilding, 0, immediate || this.reducedMotion.matches);
  }

  /** Positions queued residents outside the closed shutter under original, and lets them disperse & celebrate when open! */
  private syncPolicyQueue(immediate: boolean): void {
    if (!this.policyBuilding || this.queueSlots.length === 0) return;
    const isOpen = this.policyBuilding.targetOpen >= 0.5;
    for (const slot of this.queueSlots) {
      const { npc, queuePos, queueFacing, disperseYard } = slot;
      if (!isOpen) {
        npc.stationary = true;
        npc.activeYard = { x: worldToPx(queuePos).x - 6, y: worldToPx(queuePos).y - 6, w: 12, h: 12 };
        if (immediate) {
          npc.x = queuePos.x;
          npc.z = queuePos.z;
          npc.targetX = queuePos.x;
          npc.targetZ = queuePos.z;
          npc.heading = queueFacing;
          npc.rig.root.position.set(npc.x, 0, npc.z);
          npc.rig.root.rotation.y = npc.heading;
        } else {
          // Walk calmly back to the queue line if toggled back to closed
          npc.stationary = false;
          npc.targetX = queuePos.x;
          npc.targetZ = queuePos.z;
          npc.wait = 0;
        }
      } else {
        // Counter opened! Celebrate & disperse onto the sunlit plaza paths
        npc.stationary = false;
        npc.activeYard = disperseYard;
        const nextW = pxToWorld({
          x: disperseYard.x + npc.random() * disperseYard.w,
          y: disperseYard.y + npc.random() * disperseYard.h,
        });
        npc.targetX = nextW.x;
        npc.targetZ = nextW.z;
        npc.wait = 0.25 + npc.random() * 0.6;
      }
    }
  }

  private restoreDynamicTrees(): void {
    for (const tree of this.dynamicTrees) {
      tree.group.visible = true;
    }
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
    const placed = stopStations(this.layout, journey.steps.map((step) => this.plan.kindOf(step)));

    placed.forEach(({ point: pointPx, kind, facing }, index) => {
      const pos = pxToWorld(pointPx);
      const rig = this.markers[index] ?? createStationMarker(index + 1, this.reg);
      this.markers[index] = rig;
      rig.root.position.set(pos.x, 0, pos.z);
      rig.root.visible = true;
      this.scene.add(rig.root);
      const building = this.layout.landmarks.find((landmark) => landmark.kind === kind) ?? this.layout.landmarks[0]!;
      this.stations.push({
        pointPx,
        pos,
        rig,
        kind,
        faceYaw: facing + Math.PI,
        sign: signFrame(building),
        diffBadge: null,
      });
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
      const diffBadge = citizen && this.world.hasAmendment
        ? stepDiffBadge(citizen, this.version, index, this.plan)
        : null;
      station.diffBadge = diffBadge;
      styleStationMarker(station.rig, state, steps[index]?.result, this.reg, diffBadge);
    });
  }

  private applyVisuals(animate: boolean): void {
    for (const npc of this.npcs) {
      const state = residentVisual(npc.citizen.outcome, npc.citizen.change, this.version);
      npc.visual = state.reaction;
      if (state.reaction === 'distress') this.dimmed.add(npc.rig.root);
      else this.dimmed.delete(npc.rig.root);

      if (npc.rig.halo) {
        if (state.reaction === 'celebrate') npc.rig.halo.material = this.assets.celebrateRingMat;
        else if (state.reaction === 'distress') npc.rig.halo.material = this.assets.distressRingMat;
        else npc.rig.halo.material = this.assets.outcomeHaloMats[state.halo];
      }
      if (npc.rig.pip) {
        npc.rig.pip.material = this.assets.outcomePipMats[state.halo];
        npc.rig.pip.visible = !state.alert;
      }
      if (npc.rig.alert) {
        npc.rig.alert.visible = state.alert;
      }
      for (const sp of npc.rig.sparkles) {
        sp.visible = state.sparkles;
      }
      if (animate && state.reaction === 'celebrate') {
        npc.hopTimer = 2.4;
      } else if (state.reaction !== 'celebrate') {
        npc.hopTimer = 0;
      }
    }
  }

  // ---- Main Animation Loop -----------------------------------------------------------------------------------------

  /** Runs when active, or during the establishing fly-over before a citizen is selected. */
  private readonly syncLoop = (): void => {
    const overviewRunning = !this.citizenId && !this.reducedMotion.matches;
    const shouldRun = !this.destroyed && this.onScreen && !document.hidden && (!this.paused || overviewRunning);
    if (!shouldRun) {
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
    const overviewRunning = !this.citizenId && !this.reducedMotion.matches;
    if (this.destroyed || (this.paused && !overviewRunning)) return;
    // Slow frames run several short substeps, so the town keeps real-time pace on slower machines.
    const { steps, dt } = frameSubsteps((nowMs - this.lastFrameMs) / 1000);
    this.lastFrameMs = nowMs;

    const frameDt = steps * dt;
    for (let step = 0; step < steps; step += 1) {
      this.elapsedSec += dt;
      if (step === steps - 1) this.updateNpcs(frameDt);
      if (this.citizenId && !this.paused) {
        this.updateCameraKeyboardOrbit(dt);
        this.updateActorMovement(dt);
      }
    }

    if (this.policyBuilding) {
      updatePolicyBuildingRig(this.policyBuilding, frameDt, this.reducedMotion.matches);
    }

    // The engine hums only while the officer drives and no card or menu is open; it follows the car's speed.
    worldSound.engine(this.citizenId && this.driving && !this.paused ? Math.abs(this.car.speed) / CAR_MAX_SPEED : null);
    this.updateCamera(frameDt);
    this.camera.updateMatrixWorld();
    this.updateStationsAnimation();
    this.syncResidents(this.dimmed);
    this.updateOverlay();
    this.renderer.render(this.scene, this.camera);
    if (!this.destroyed && (!this.paused || (!this.citizenId && !this.reducedMotion.matches))) {
      this.rafId = requestAnimationFrame(this.tick);
    }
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
    const actor = this.citizenId ? this.activeActorPos() : this.plazaCenter;
    const canStroll = !this.paused || !this.citizenId;
    const shutterClosed = this.policyBuilding ? this.policyBuilding.targetOpen < 0.5 : false;
    this.nearby.length = 0;
    for (const npc of this.npcs) {
      const dx = actor.x - npc.x;
      const dz = actor.z - npc.z;
      npc.rig.root.visible = npc.id !== this.citizenId && dx * dx + dz * dz < 85 * 85;
      if (!npc.rig.root.visible) continue;
      this.nearby.push(npc);

      let moveSpeed = 0;
      if (canStroll && !npc.stationary) {
        if (npc.wait > 0) {
          npc.wait -= dt;
        } else {
          const tdx = npc.targetX - npc.x;
          const tdz = npc.targetZ - npc.z;
          const gap = Math.hypot(tdx, tdz);
          if (gap < 0.25) {
            const qSlot = shutterClosed ? this.queueSlots.find((s) => s.npc === npc) : undefined;
            if (qSlot) {
              npc.stationary = true;
              npc.heading = qSlot.queueFacing;
            } else {
              npc.wait = 1.4 + npc.random() * 2.8;
              const nextPx: Point = {
                x: npc.activeYard.x + npc.random() * npc.activeYard.w,
                y: npc.activeYard.y + npc.random() * npc.activeYard.h,
              };
              const nextW = pxToWorld(nextPx);
              npc.targetX = nextW.x;
              npc.targetZ = nextW.z;
            }
          } else {
            const step = Math.min(gap, npc.speed * dt);
            npc.x += (tdx / gap) * step;
            npc.z += (tdz / gap) * step;
            npc.heading = lerpAngle(npc.heading, Math.atan2(-tdx, -tdz), 1 - Math.exp(-8 * dt));
            moveSpeed = npc.speed;
            npc.walkCycle += moveSpeed * dt * 1.6;
          }
        }
      }

      // Live celebration hops, rising sparkles, overhead outcome pips & semantic outcome halos
      let hop = 0;
      const animT = this.reducedMotion.matches ? 0 : t;
      if (npc.rig.pip && npc.rig.pip.visible) {
        npc.rig.pip.position.y = 2.24 + Math.sin(animT * 2.4 + npc.sparklePhase) * 0.05;
        npc.rig.pip.rotation.y = animT * 1.4 + npc.sparklePhase;
      }

      if (npc.visual === 'celebrate') {
        if (npc.hopTimer > 0) npc.hopTimer = Math.max(0, npc.hopTimer - dt);
        const bounceAmp = npc.hopTimer > 0 ? 0.42 : 0.14;
        hop = Math.abs(Math.sin(animT * 6.5 + npc.sparklePhase)) * bounceAmp;
        npc.rig.sparkles.forEach((sp, i) => {
          const cycle = (animT * 0.9 + npc.sparklePhase + i * 0.25) % 1;
          const angle = animT * 2.4 + i * (Math.PI / 2);
          sp.position.set(Math.cos(angle) * 0.55, 0.7 + cycle * 1.9, Math.sin(angle) * 0.55);
          sp.rotation.y = animT * 4;
          const s = Math.sin(cycle * Math.PI);
          sp.scale.setScalar(0.35 + s * 0.95);
        });
        if (npc.rig.halo) {
          const s = 1.04 + 0.16 * Math.sin(animT * 4.5 + npc.sparklePhase);
          npc.rig.halo.scale.setScalar(s);
        }
      } else if (npc.visual === 'distress') {
        if (npc.rig.alert) {
          npc.rig.alert.position.y = 2.52 + Math.sin(animT * 5.2 + npc.sparklePhase) * 0.14;
          npc.rig.alert.rotation.y = animT * 2.8;
          const pulse = 0.92 + 0.18 * Math.sin(animT * 6.0);
          npc.rig.alert.scale.setScalar(pulse);
        }
        if (npc.rig.halo) {
          const s = 1.05 + 0.18 * Math.sin(animT * 5.5 + npc.sparklePhase);
          npc.rig.halo.scale.setScalar(s);
        }
      } else if (npc.rig.halo) {
        const changesAcrossVersions = npc.citizen.outcome.original !== npc.citizen.outcome.amended;
        const pulse = changesAcrossVersions ? 1.0 + 0.08 * Math.sin(animT * 3.0 + npc.sparklePhase) : 1;
        npc.rig.halo.scale.setScalar(pulse);
      }

      if (this.citizenId && this.makeWayForCar(npc, dt)) moveSpeed = Math.max(moveSpeed, 3.5);

      npc.rig.root.position.set(npc.x, 0, npc.z);
      npc.rig.root.rotation.y = npc.heading;
      const idlePhase = this.reducedMotion.matches ? 0 : t * 2.1 + npc.sparklePhase;
      animateCharacterRig(npc.rig, npc.walkCycle, moveSpeed, hop, idlePhase);
    }
  }

  /**
   * Townsfolk make way for the car: anyone in its path steps briskly to the nearer side, and no one ever stands inside
   * it, parked or moving. A queued resident steps out and walks back to their place a little later. Returns true when
   * the resident moved.
   */
  private makeWayForCar(npc: NpcEntity, dt: number): boolean {
    const car = this.car;
    let moved = false;
    if (this.driving && Math.abs(car.speed) > 0.5) {
      const fwdX = -Math.sin(car.heading);
      const fwdZ = -Math.cos(car.heading);
      const rightX = Math.cos(car.heading);
      const rightZ = -Math.sin(car.heading);
      const relX = npc.x - car.x;
      const relZ = npc.z - car.z;
      const along = (relX * fwdX + relZ * fwdZ) * Math.sign(car.speed);
      const side = relX * rightX + relZ * rightZ;
      const lane = CAR_BODY_RADIUS + 0.9;
      if (along > -1.5 && along < 2.6 + Math.abs(car.speed) * 0.55 && Math.abs(side) < lane) {
        const away = side >= 0 ? 1 : -1;
        const step = Math.min(4.8 * dt, lane - Math.abs(side));
        npc.x += rightX * away * step;
        npc.z += rightZ * away * step;
        npc.heading = Math.atan2(-rightX * away, -rightZ * away);
        moved = true;
      }
    }
    const clear = pushClearOfCar(npc, car);
    if (clear) {
      npc.x = clear.x;
      npc.z = clear.z;
      moved = true;
    }
    if (!moved) return false;
    const inside = resolveCircleCollisions(npc.x, npc.z, 0.4, this.colliders, this.bounds);
    npc.x = inside.x;
    npc.z = inside.z;
    const slot = this.queueSlots.find((q) => q.npc === npc);
    if (slot && this.policyBuilding && this.policyBuilding.targetOpen < 0.5) {
      npc.stationary = false;
      npc.targetX = slot.queuePos.x;
      npc.targetZ = slot.queuePos.z;
    } else {
      npc.targetX = npc.x;
      npc.targetZ = npc.z;
    }
    npc.wait = Math.max(npc.wait, 1.8);
    return true;
  }

  private updateStationsAnimation(): void {
    const t = this.reducedMotion.matches ? 0 : this.elapsedSec;
    const next = this.stations[this.nextStation];
    const actor = this.activeActorPos();
    const goal = this.route[0] ?? next?.pos;
    this.arrows.visible = false;
    if (goal && this.nextStation < this.walkEnd && !this.paused && this.citizenId) {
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
    const isNextStop = (index: number) => index === this.nextStation && index < this.walkEnd;
    this.stations.forEach((station, index) => {
      // While a stop card is open, hide all non-active stop markers & floating rings so they never photobomb the view!
      if (this.cardStop) {
        const isOpenStop = station === this.cardStop;
        station.rig.root.visible = isOpenStop;
        if (isOpenStop) {
          station.rig.beam.visible = false;
          station.rig.floatingRing.visible = false;
          station.rig.badge.visible = false;
          station.rig.groundRing.scale.setScalar(1);
        }
        return;
      }

      station.rig.root.visible = true;
      const isNext = isNextStop(index);
      const camDist = Math.hypot(this.camera.position.x - station.pos.x, this.camera.position.z - station.pos.z);
      // Fade the overhead badge, ring and beam as the camera reaches the stop, so they never fill the view up close.
      // And as the officer reaches it: the [E] prompt names the stop there, so the badge need not fill the view.
      const actorDist = Math.hypot(actor.x - station.pos.x, actor.z - station.pos.z);
      const farFade = Math.min(clamp((camDist - 4.2) / 3.8, 0, 1), isNextStop(index) ? clamp((actorDist - 2.2) / 3.2, 0, 1) : 1);
      const shown = farFade > 0.05;

      if (isNext) {
        station.rig.floatingRing.quaternion.copy(this.camera.quaternion);
        const bob = 3.1 + Math.sin(t * 2.3) * 0.12;
        station.rig.floatingRing.position.y = bob;
        station.rig.badge.position.y = bob;
        station.rig.beam.visible = shown;
        // From afar the next stop's beam stands well above the rooftops, so it can be found from anywhere in town.
        station.rig.beam.scale.set(1, 1 + 5 * clamp((actorDist - 9) / 14, 0, 1), 1);
        station.rig.floatingRing.visible = shown;
        station.rig.badge.visible = shown;
        station.rig.beamMat.opacity = (0.24 + 0.10 * Math.sin(t * 3.2)) * farFade;
        station.rig.badgeMat.opacity = station.rig.badgeOpacity * farFade;
        const ringPulse = 1.0 + 0.08 * Math.sin(t * 3.6);
        station.rig.groundRing.scale.setScalar(ringPulse);
      } else if (station.diffBadge !== null && index >= this.nextStation) {
        const bob = 2.95 + Math.sin(t * 2.5) * 0.10;
        station.rig.badge.position.y = bob;
        station.rig.badge.visible = shown;
        station.rig.beam.visible = shown;
        station.rig.beam.scale.set(1, 1, 1);
        station.rig.floatingRing.visible = false;
        station.rig.beamMat.opacity = (0.20 + 0.08 * Math.sin(t * 3.0)) * farFade;
        station.rig.badgeMat.opacity = station.rig.badgeOpacity * farFade;
        const ringPulse = 1.0 + 0.06 * Math.sin(t * 3.2);
        station.rig.groundRing.scale.setScalar(ringPulse);
      } else {
        station.rig.badge.position.y = 2.8;
        station.rig.badge.visible = shown;
        station.rig.beam.visible = false;
        station.rig.floatingRing.visible = false;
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
    const pose = computeChaseCamera(actor, this.camYaw, this.camPitch, this.driving);
    // A spring arm: the camera comes in along its arm rather than stand inside or behind a wall.
    const focus = { x: actor.x, y: pose.lookAt.y, z: actor.z };
    return { position: clipCameraArm(focus, pose.position, this.walls), lookAt: pose.lookAt };
  }

  private syncPlayerVisibility(): void {
    this.playerRig.root.visible = Boolean(this.citizenId) && !this.driving && (this.cameraMode === 'third' || this.cardStop !== null);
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
    this.camTransition = null;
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
    // 1. Establishing sunlit fly-over while no citizen is selected yet
    if (!this.citizenId) {
      const overview = computeOverviewCamera(this.plazaCenter, this.elapsedSec, this.reducedMotion.matches);
      this.camCurrentPos.set(overview.position.x, overview.position.y, overview.position.z);
      this.camCurrentLook.set(overview.lookAt.x, overview.lookAt.y, overview.lookAt.z);
      this.camera.position.copy(this.camCurrentPos);
      this.camera.lookAt(this.camCurrentLook);
      return;
    }

    // 2. Smooth camera transition: either 1.4 s policy-switch showcase pan or 0.95 s entry descent
    if (this.camTransition) {
      const tr = this.camTransition;
      const elapsed = this.elapsedSec - tr.startSec;
      if (elapsed >= tr.duration) {
        this.camTransition = null;
      } else if (tr.returnToPlayer) {
        const easeOut = (u: number) => 1 - Math.pow(1 - clamp(u, 0, 1), 3);
        const easeInOut = (u: number) => {
          const c = clamp(u, 0, 1);
          return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
        };
        const panInEnd = 0.36;
        const holdEnd = tr.duration - 0.28;
        if (elapsed <= panInEnd) {
          const k = easeOut(elapsed / panInEnd);
          this.camCurrentPos.lerpVectors(tr.fromPos, tr.targetPos, k);
          this.camCurrentLook.lerpVectors(tr.fromLook, tr.targetLook, k);
        } else if (elapsed <= holdEnd) {
          this.camCurrentPos.copy(tr.targetPos);
          this.camCurrentLook.copy(tr.targetLook);
        } else {
          const playerPose = this.activeCameraPose();
          this.camGoalPos.set(playerPose.position.x, playerPose.position.y, playerPose.position.z);
          this.camGoalLook.set(playerPose.lookAt.x, playerPose.lookAt.y, playerPose.lookAt.z);
          const k = easeInOut((elapsed - holdEnd) / Math.max(0.05, tr.duration - holdEnd));
          this.camCurrentPos.lerpVectors(tr.targetPos, this.camGoalPos, k);
          this.camCurrentLook.lerpVectors(tr.targetLook, this.camGoalLook, k);
        }
        this.camera.position.copy(this.camCurrentPos);
        this.camera.lookAt(this.camCurrentLook);
        return;
      } else {
        const playerPose = this.activeCameraPose();
        this.camGoalPos.set(playerPose.position.x, playerPose.position.y, playerPose.position.z);
        this.camGoalLook.set(playerPose.lookAt.x, playerPose.lookAt.y, playerPose.lookAt.z);
        const k = 1 - Math.pow(1 - clamp(elapsed / tr.duration, 0, 1), 3);
        this.camCurrentPos.lerpVectors(tr.fromPos, this.camGoalPos, k);
        this.camCurrentLook.lerpVectors(tr.fromLook, this.camGoalLook, k);
        this.camera.position.copy(this.camCurrentPos);
        this.camera.lookAt(this.camCurrentLook);
        return;
      }
    }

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
      if (this.width >= 640) {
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
    // First person too: from the citizen's eyes the stop's building filled the view, cut its sign in half and hid the
    // citizen and the ring, so a card is always framed from outside, as in third person.
    this.syncPlayerVisibility();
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

    // Hide any tree near the stop camera or its line of sight so trunks/canopies never clip into stop cards
    for (const tree of this.dynamicTrees) {
      const distCamSq = (tree.pos.x - pose.position.x) ** 2 + (tree.pos.z - pose.position.z) ** 2;
      const distRaySq = pointToSegmentDistSq(
        tree.pos.x,
        tree.pos.z,
        pose.position.x,
        pose.position.z,
        station.sign.x,
        station.sign.z,
      );
      tree.group.visible = distCamSq > 4.4 * 4.4 && distRaySq > 3.2 * 3.2;
    }
  }

  private toggleCar(): void {
    if (!this.citizenId) return;
    this.camTransition = null;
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

  // ---- Projected Crisp Civic Zero Light HTML Overlay Pills ---------------------------------------------------------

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

    const panelCss =
      'background:rgba(255,255,255,0.95);color:#0F172A;border:1px solid #E2E8F0;' +
      'box-shadow:0 4px 12px rgba(15,23,42,0.10),0 1px 2px rgba(15,23,42,0.06);';
    const keyCapCss =
      'display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 6px;' +
      'border-radius:4px;background:#F8FAFC;color:#0F172A;border:1px solid #CBD5E1;border-bottom:2px solid #94A3B8;' +
      'font-size:12px;font-weight:700;line-height:1;';

    const makePill = (keyText: string, testId: string) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.addEventListener('click', keyText === 'E' ? this.onInteract : this.onCar);
      pill.dataset.testid = testId;
      pill.style.cssText =
        'position:absolute;pointer-events:auto;cursor:pointer;display:none;align-items:center;gap:8px;padding:6px 12px 6px 8px;border-radius:8px;' +
        panelCss +
        'font-size:13px;font-weight:600;line-height:1.2;' +
        'transform:translate(-50%,-100%);white-space:nowrap;';

      const cap = document.createElement('kbd');
      cap.textContent = keyText;
      cap.style.cssText = keyCapCss;

      const label = document.createElement('span');
      pill.appendChild(cap);
      pill.appendChild(label);
      overlay.appendChild(pill);
      return { pill, label };
    };

    const interact = makePill('E', 'world-prompt-interact');
    const car = makePill('F', 'world-prompt-car');

    // Bottom-right Civic Zero view indicator ("Third-person [V]" / "First-person [V]")
    const viewPill = document.createElement('div');
    viewPill.dataset.testid = 'world-camera-mode';
    viewPill.style.cssText =
      'position:absolute;right:12px;bottom:10px;display:none;align-items:center;gap:6px;padding:4px 8px 4px 10px;' +
      'border-radius:8px;' +
      panelCss +
      'font-size:12px;font-weight:600;white-space:nowrap;';
    const viewLabel = document.createElement('span');
    viewLabel.textContent = 'Third-person';
    const viewKey = document.createElement('kbd');
    viewKey.textContent = 'V';
    viewKey.style.cssText =
      'display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 5px;' +
      'border-radius:4px;background:#F8FAFC;color:#0F172A;border:1px solid #CBD5E1;border-bottom:2px solid #94A3B8;' +
      'font-size:11px;font-weight:700;line-height:1;';
    viewPill.appendChild(viewLabel);
    viewPill.appendChild(viewKey);
    overlay.appendChild(viewPill);

    // Bottom-center Civic Zero controls hint — cleanly clear of the top-left HUD in both overlay & fullscreen modes
    const controlsHint = document.createElement('div');
    controlsHint.dataset.testid = 'world-controls-hint';
    controlsHint.style.cssText =
      'position:absolute;left:50%;bottom:10px;transform:translateX(-50%);display:none;' +
      'padding:5px 12px;border-radius:8px;' +
      panelCss +
      'color:#334155;font-size:12px;font-weight:500;letter-spacing:0.01em;' +
      'white-space:nowrap;max-width:calc(100% - 260px);overflow:hidden;text-overflow:ellipsis;';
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
    const showHint = active && this.width > 520;
    this.controlsHint.style.display = showHint ? 'block' : 'none';
    this.guide.style.bottom = showHint ? '52px' : '12px';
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

    // 2. Car prompt ([F] Drive car only when walking right beside the car door; [F] Exit car while driving)
    if (this.driving) {
      if (this.carLabel.textContent !== words['guide.exit']) this.carLabel.textContent = words['guide.exit'];
      this.carPill.style.left = '50%';
      this.carPill.style.top = `${Math.max(64, this.height - (showHint ? 52 : 16))}px`;
      this.carPill.style.display = 'inline-flex';
    } else if (!this.route.length && this.width >= 480 && isNearCarDoor(this.player, this.car)) {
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
      this.cardView = w >= 640;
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
    if (['w', 'a', 's', 'd', 'q', 'c', 'e', 'f'].includes(key) || key.startsWith('arrow')) {
      this.route = [];
      this.camTransition = null;
    }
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
    this.camTransition = null;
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

/** The resolution scale for software WebGL, where every pixel costs CPU time. */
const SOFTWARE_PIXEL_RATIO = 0.6;

/** Says whether WebGL runs on the CPU (SwiftShader, llvmpipe and the like) rather than a graphics card. */
function isSoftwareRenderer(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = (probe.getContext('webgl2') ?? probe.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return false;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch {
    return false;
  }
}

/** True when a key press is meant for a text field, not the 3D town. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}
