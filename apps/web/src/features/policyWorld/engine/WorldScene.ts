import * as Phaser from 'phaser';
import type { GameEvents, PolicyVersion, WorldCitizen, WorldData } from '../types';
import { JOURNEY_QUEST_ID as JOURNEY_QUEST } from './constants';
import { journeyOf, walkLength } from './journey';
import { stationPoints, TILE, type Point, type Rect, type WorldLayout } from './layout';
import { npcVisual, type NpcVisual } from './npcVisual';
import { hashString, seededRandom } from './rng';
import { statusPalette, talkRing, worldPalette } from '../ui/palette';
import { makeTextures, NPC_STYLES } from './textures';

// The town scene: tiles, houses, the aid office and trees as solid obstacles, the other citizens wandering their front
// yards, and, once a journey starts, the player as one citizen walking to numbered markers, one per journey step.
// Loaded only through engine/index.ts's dynamic import, so Phaser never reaches the main bundle.


const WALK_SPEED = 170;
const TALK_RADIUS = 56;
const STATION_RADIUS = 44;
const NPC_SPEED = [18, 34] as const;

interface Npc {
  citizen: WorldCitizen;
  sprite: Phaser.GameObjects.Image;
  yard: Rect;
  x: number;
  y: number;
  target: Point;
  wait: number;
  speed: number;
  hop: number;
  visual: NpcVisual;
  glow: Phaser.GameObjects.Image | null;
  alert: Phaser.GameObjects.Image | null;
  random: () => number;
}

interface Station {
  point: Point;
  ring: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
}

export interface SceneSetup {
  world: WorldData;
  layout: WorldLayout;
  events: GameEvents;
  onReady: (scene: WorldScene) => void;
}

export interface MinimapSnapshot {
  player: Point | null;
  citizens: { id: string; x: number; y: number; change: WorldCitizen['change'] }[];
  stations: { x: number; y: number; state: 'done' | 'next' | 'later' }[];
}

type KeyName = 'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export class WorldScene extends Phaser.Scene {
  private readonly setup: SceneSetup;
  private version: PolicyVersion = 'original';
  private citizenId: string | null = null;
  private player: Phaser.Physics.Arcade.Image | null = null;
  private walls: Phaser.GameObjects.Zone[] = [];
  private npcs: Npc[] = [];
  private stations: Station[] = [];
  private nextStation = 0;
  private walkEnd = 0;
  private paused = false;
  private keys: Partial<Record<KeyName, Phaser.Input.Keyboard.Key>> = {};
  private prompt: Phaser.GameObjects.Container | null = null;
  private promptText: Phaser.GameObjects.Text | null = null;
  private focusRing: Phaser.GameObjects.Image | null = null;
  private refollowTimer: Phaser.Time.TimerEvent | null = null;

  constructor(setup: SceneSetup) {
    super({ key: 'policy-world' });
    this.setup = setup;
  }

  create(): void {
    const { layout } = this.setup;
    makeTextures(this);
    this.cameras.main.setBackgroundColor(worldPalette.road.css);
    this.physics.world.setBounds(0, 0, layout.width, layout.height);

    const map = this.make.tilemap({ data: layout.tiles, tileWidth: TILE, tileHeight: TILE });
    const tileset = map.addTilesetImage('tiles', 'tiles', TILE, TILE, 0, 0);
    if (tileset) map.createLayer(0, tileset, 0, 0)?.setDepth(0);

    this.buildObstacles();
    this.buildNpcs();
    this.buildPrompt();

    const camera = this.cameras.main;
    camera.setBounds(0, 0, layout.width, layout.height);
    camera.centerOn(layout.spawn.x, layout.spawn.y);
    camera.setRoundPixels(true);

    this.bindKeys();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.input.keyboard?.removeAllListeners());
    this.setup.onReady(this);
  }

  /** Starts (or restarts) the walk as one citizen under one version: the player at their home, markers for each step. */
  startJourney(citizenId: string, version: PolicyVersion): void {
    const citizen = this.setup.world.citizens.find((each) => each.id === citizenId);
    if (!citizen) return;
    this.citizenId = citizenId;
    this.version = version;
    for (const npc of this.npcs) npc.sprite.setVisible(npc.citizen.id !== citizenId);
    const home = this.setup.layout.homes.find((each) => each.citizenId === citizenId)?.start ?? this.setup.layout.spawn;
    if (!this.player) {
      this.player = this.physics.add.image(home.x, home.y, 'player').setDepth(22);
      this.player.setCircle(10, 4, 4).setCollideWorldBounds(true);
      this.physics.add.collider(this.player, this.walls);
    }
    this.player.setPosition(home.x, home.y).setVelocity(0, 0);
    this.followPlayer(true);
    this.buildStations();
    this.applyVisuals(false);
  }

  /** Switches the policy version: townsfolk change look, and an active walk restarts under the new version. */
  setVersion(version: PolicyVersion): void {
    if (version === this.version) return;
    if (this.citizenId) this.startJourney(this.citizenId, version);
    else {
      this.version = version;
      this.applyVisuals(true);
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.player?.setVelocity(0, 0);
  }

  /** Pans the camera to a citizen, rings them for a moment, then goes back to following the player. */
  focusCitizen(citizenId: string): void {
    const npc = this.npcs.find((each) => each.citizen.id === citizenId);
    if (!npc) return;
    const camera = this.cameras.main;
    camera.stopFollow();
    camera.pan(npc.x, npc.y, 600, 'Sine.easeInOut');
    this.focusRing?.destroy();
    this.focusRing = this.add.image(npc.x, npc.y, 'ring').setDepth(45).setTint(talkRing.inner.hex);
    this.tweens.add({ targets: this.focusRing, scale: { from: 1.6, to: 1 }, alpha: { from: 1, to: 0.2 }, duration: 700, yoyo: true, repeat: 1 });
    this.refollowTimer?.remove();
    this.refollowTimer = this.time.delayedCall(2200, () => {
      this.focusRing?.destroy();
      this.focusRing = null;
      this.followPlayer(false);
    });
  }

  minimap(): MinimapSnapshot {
    return {
      player: this.player ? { x: this.player.x, y: this.player.y } : null,
      citizens: this.npcs
        .filter((npc) => npc.citizen.id !== this.citizenId)
        .map((npc) => ({ id: npc.citizen.id, x: npc.x, y: npc.y, change: npc.citizen.change })),
      stations: this.stations.map((station, index) => ({
        ...station.point,
        state: index < this.nextStation ? 'done' : index === this.nextStation && index < this.walkEnd ? 'next' : 'later',
      })),
    };
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    this.moveNpcs(dt, time);
    if (!this.player) return;
    if (this.paused) {
      this.player.setVelocity(0, 0);
      return;
    }
    this.movePlayer();
    this.updatePrompt();
  }

  // ---- building -------------------------------------------------------------------------------------------------------

  private solid(rect: Rect): void {
    const zone = this.add.zone(rect.x + rect.w / 2, rect.y + rect.h / 2, rect.w, rect.h);
    this.physics.add.existing(zone, true);
    this.walls.push(zone);
  }

  private buildObstacles(): void {
    const { layout } = this.setup;
    for (const house of layout.houses) {
      this.add.image(house.rect.x + house.rect.w / 2, house.rect.y + house.rect.h / 2, `house-${house.style}`).setDepth(10);
      this.solid({ x: house.rect.x + 2, y: house.rect.y + 2, w: house.rect.w - 6, h: house.rect.h - 8 });
    }
    const office = layout.aidOffice.rect;
    this.add.image(office.x + office.w / 2, office.y + office.h / 2, 'aid-office').setDepth(10);
    this.solid({ x: office.x + 2, y: office.y + 2, w: office.w - 8, h: office.h - 14 });
    for (const tree of layout.trees) {
      this.add.image(tree.x, tree.y, `tree-${tree.variant}`).setDepth(30);
      this.solid({ x: tree.x - 9, y: tree.y - 9, w: 18, h: 18 });
    }
    for (const pond of layout.ponds) this.solid(pond);
  }

  private buildNpcs(): void {
    const { world, layout } = this.setup;
    const byId = new Map(world.citizens.map((citizen) => [citizen.id, citizen]));
    for (const home of layout.homes) {
      const citizen = byId.get(home.citizenId);
      if (!citizen) continue;
      const random = seededRandom(hashString(`walk:${citizen.id}`));
      const style = hashString(citizen.id) % NPC_STYLES;
      const sprite = this.add.image(home.start.x, home.start.y, `npc-${style}`).setDepth(20);
      this.npcs.push({
        citizen,
        sprite,
        yard: home.yard,
        x: home.start.x,
        y: home.start.y,
        target: { ...home.start },
        wait: random() * 3,
        speed: NPC_SPEED[0] + random() * (NPC_SPEED[1] - NPC_SPEED[0]),
        hop: 0,
        visual: 'neutral',
        glow: null,
        alert: null,
        random,
      });
    }
  }

  private buildPrompt(): void {
    const key = this.add.image(0, 0, 'keycap');
    const letter = this.add.text(0, 0, 'E', { fontFamily: 'system-ui, sans-serif', fontSize: '16px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5);
    this.promptText = this.add
      .text(18, 0, '', { fontFamily: 'system-ui, sans-serif', fontSize: '14px', color: '#ffffff', backgroundColor: worldPalette.ink.css, padding: { x: 6, y: 3 } })
      .setOrigin(0, 0.5);
    this.prompt = this.add.container(0, 0, [key, letter, this.promptText]).setDepth(50).setVisible(false);
  }

  private buildStations(): void {
    for (const station of this.stations) {
      station.ring.destroy();
      station.label.destroy();
    }
    this.stations = [];
    this.nextStation = 0;
    const citizen = this.currentCitizen();
    if (!citizen) return;
    const journey = journeyOf(citizen, this.version);
    this.walkEnd = walkLength(journey);
    const points = stationPoints(this.setup.layout, journey.steps.length);
    points.forEach((point, index) => {
      const ring = this.add.image(point.x, point.y, 'ring').setDepth(15);
      const label = this.add
        .text(point.x, point.y, String(index + 1), { fontFamily: 'system-ui, sans-serif', fontSize: '16px', fontStyle: 'bold', color: worldPalette.ink.css })
        .setOrigin(0.5)
        .setDepth(16);
      this.stations.push({ point, ring, label });
    });
    this.paintStations();
    this.setup.events.onQuestProgress(JOURNEY_QUEST, 0, this.walkEnd);
  }

  private paintStations(): void {
    const citizen = this.currentCitizen();
    const steps = citizen ? journeyOf(citizen, this.version).steps : [];
    this.stations.forEach((station, index) => {
      const done = index < this.nextStation;
      const next = index === this.nextStation && index < this.walkEnd;
      const unreachable = index >= this.walkEnd;
      const result = steps[index]?.result;
      const tint = done ? (result === 'blocked' ? statusPalette.blocked.hex : result === 'unclear' ? statusPalette.unclear.hex : statusPalette.helped.hex) : next ? talkRing.inner.hex : worldPalette.kerb.hex;
      station.ring.setTint(tint).setAlpha(unreachable ? 0.35 : 1).setScale(next ? 1.15 : 1);
      station.label.setAlpha(unreachable ? 0.4 : 1).setColor(done && result !== 'unclear' ? worldPalette.white.css : worldPalette.ink.css);
      station.label.setBackgroundColor(done ? '#00000000' : '#ffffffcc');
    });
  }

  // ---- input ----------------------------------------------------------------------------------------------------------

  private bindKeys(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const codes = Phaser.Input.Keyboard.KeyCodes;
    for (const name of ['W', 'A', 'S', 'D', 'UP', 'DOWN', 'LEFT', 'RIGHT'] as const) this.keys[name] = keyboard.addKey(codes[name], false);
    keyboard.addCapture([codes.UP, codes.DOWN, codes.LEFT, codes.RIGHT]);
    const ignore = (event: KeyboardEvent) => this.paused || event.repeat || event.ctrlKey || event.altKey || event.metaKey || isTyping(event.target);
    keyboard.on('keydown-E', (event: KeyboardEvent) => { if (!ignore(event)) this.interact(); });
    keyboard.on('keydown-F', (event: KeyboardEvent) => { if (!ignore(event)) this.interact(); });
    keyboard.on('keydown-T', (event: KeyboardEvent) => {
      if (ignore(event) || !this.setup.world.hasAmendment) return;
      const next: PolicyVersion = this.version === 'original' ? 'amended' : 'original';
      this.setVersion(next);
      this.setup.events.onToggle(next);
    });
  }

  private down(...names: KeyName[]): boolean {
    return names.some((name) => this.keys[name]?.isDown);
  }

  private movePlayer(): void {
    const player = this.player;
    if (!player) return;
    let vx = 0;
    let vy = 0;
    if (this.down('A', 'LEFT')) vx -= 1;
    if (this.down('D', 'RIGHT')) vx += 1;
    if (this.down('W', 'UP')) vy -= 1;
    if (this.down('S', 'DOWN')) vy += 1;
    if (vx === 0 && vy === 0) {
      player.setVelocity(0, 0);
      return;
    }
    const length = Math.hypot(vx, vy);
    player.setVelocity((vx / length) * WALK_SPEED, (vy / length) * WALK_SPEED);
    player.setRotation(Phaser.Math.Angle.RotateTo(player.rotation, Math.atan2(vy, vx), 0.25));
  }

  /** What E would do right now: arrive at the next marker if standing on it, else talk to the nearest citizen. */
  private target(): { kind: 'station'; index: number } | { kind: 'citizen'; npc: Npc } | null {
    const player = this.player;
    if (!player) return null;
    const station = this.stations[this.nextStation];
    if (station && this.nextStation < this.walkEnd && distance(player, station.point) <= STATION_RADIUS) {
      return { kind: 'station', index: this.nextStation };
    }
    let nearest: Npc | null = null;
    let best = TALK_RADIUS;
    for (const npc of this.npcs) {
      if (npc.citizen.id === this.citizenId) continue;
      const gap = distance(player, npc);
      if (gap <= best) {
        best = gap;
        nearest = npc;
      }
    }
    return nearest ? { kind: 'citizen', npc: nearest } : null;
  }

  private interact(): void {
    const target = this.target();
    if (!target) return;
    if (target.kind === 'citizen') {
      const { npc } = target;
      npc.wait = 4;
      this.setPaused(true);
      if (this.player) npc.sprite.setRotation(Math.atan2(this.player.y - npc.y, this.player.x - npc.x));
      this.setup.events.onTalk(npc.citizen.id);
      return;
    }
    this.nextStation = target.index + 1;
    this.setPaused(true);
    this.paintStations();
    this.setup.events.onQuestProgress(JOURNEY_QUEST, this.nextStation, this.walkEnd);
  }

  private updatePrompt(): void {
    const prompt = this.prompt;
    const text = this.promptText;
    if (!prompt || !text) return;
    const target = this.target();
    if (!target) {
      prompt.setVisible(false);
      return;
    }
    if (target.kind === 'station') {
      const station = this.stations[target.index];
      if (!station) return;
      const step = this.currentCitizen() ? journeyOf(this.currentCitizen() as WorldCitizen, this.version).steps[target.index] : undefined;
      text.setText(step?.label ?? String(target.index + 1));
      prompt.setPosition(station.point.x - 14, station.point.y - 40).setVisible(true);
      return;
    }
    text.setText(target.npc.citizen.displayName);
    prompt.setPosition(target.npc.x - 14, target.npc.y - 34).setVisible(true);
  }

  // ---- townsfolk ------------------------------------------------------------------------------------------------------

  private moveNpcs(dt: number, time: number): void {
    const pulse = 0.55 + 0.35 * Math.sin(time / 260);
    for (const npc of this.npcs) {
      if (!this.paused) this.wander(npc, dt);
      const y = npc.y + npc.hop;
      npc.sprite.setPosition(npc.x, y);
      if (npc.glow) npc.glow.setPosition(npc.x, npc.y).setAlpha(pulse);
      if (npc.alert) npc.alert.setPosition(npc.x, y - 24);
    }
  }

  private wander(npc: Npc, dt: number): void {
    if (npc.wait > 0) {
      npc.wait -= dt;
      return;
    }
    const dx = npc.target.x - npc.x;
    const dy = npc.target.y - npc.y;
    const gap = Math.hypot(dx, dy);
    if (gap < 2) {
      npc.wait = 1 + npc.random() * 3;
      npc.target = { x: npc.yard.x + npc.random() * npc.yard.w, y: npc.yard.y + npc.random() * npc.yard.h };
      return;
    }
    const step = Math.min(gap, npc.speed * dt);
    npc.x += (dx / gap) * step;
    npc.y += (dy / gap) * step;
    npc.sprite.setRotation(Math.atan2(dy, dx));
  }

  /** Gives each townsperson the look their change calls for under the version on show; animate plays the jump. */
  private applyVisuals(animate: boolean): void {
    const player = this.player ?? { x: this.setup.layout.spawn.x, y: this.setup.layout.spawn.y };
    for (const npc of this.npcs) {
      const visual = npcVisual(npc.citizen.change, this.version);
      if (visual === npc.visual) continue;
      npc.visual = visual;
      npc.glow?.destroy();
      npc.glow = null;
      npc.alert?.destroy();
      npc.alert = null;
      if (visual === 'celebrate') {
        npc.glow = this.add.image(npc.x, npc.y, 'glow').setDepth(19);
        if (animate) {
          this.tweens.add({
            targets: npc,
            hop: -12,
            duration: 170,
            yoyo: true,
            repeat: 2,
            ease: 'Quad.easeOut',
            delay: Math.min(700, distance(player, npc) / 3),
          });
        }
      }
      if (visual === 'distress') {
        npc.alert = this.add.image(npc.x, npc.y - 24, 'alert').setDepth(40);
        if (animate) this.tweens.add({ targets: npc.alert, scale: { from: 0, to: 1 }, duration: 260, ease: 'Back.easeOut' });
      }
    }
  }

  // ---- helpers --------------------------------------------------------------------------------------------------------

  private currentCitizen(): WorldCitizen | undefined {
    return this.setup.world.citizens.find((citizen) => citizen.id === this.citizenId);
  }

  private followPlayer(snap: boolean): void {
    if (!this.player) return;
    const camera = this.cameras.main;
    camera.startFollow(this.player, true, 0.12, 0.12);
    if (snap) camera.centerOn(this.player.x, this.player.y);
  }
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** True when a key press is meant for a text field, not the game. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}
