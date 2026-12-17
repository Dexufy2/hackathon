import * as THREE from 'three';
import type { JourneyStepResult, Outcome } from '../types';
import { reactionPalette, statusPalette, talkRing, worldPalette, worldShadowAlpha } from '../ui/palette';
import { TILE, TILES, type HouseLayout, type LandmarkKind, type LandmarkLayout, type TreeLayout, type WorldLayout } from './layout';
import { GRAND_SIGN, pxToWorld, SIDE_SIGN, WORLD_SCALE } from './physics';

// Procedural 3D builders for Civic Zero's Malaysian Civic Town.
// Strictly lazy-loaded through World3DScene.ts so Three.js never enters the main bundle.
// Every geometry, material, and CanvasTexture is registered in ResourceRegistry for leak-free disposal.

export class ResourceRegistry {
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly materials = new Set<THREE.Material>();
  private readonly textures = new Set<THREE.Texture>();
  private readonly batches = new Set<THREE.InstancedMesh>();
  readonly badges = new Map<string, THREE.CanvasTexture>();

  instances(mesh: THREE.InstancedMesh): THREE.InstancedMesh {
    this.batches.add(mesh);
    return mesh;
  }

  geo<T extends THREE.BufferGeometry>(geometry: T): T {
    this.geometries.add(geometry);
    return geometry;
  }

  mat<T extends THREE.Material>(material: T): T {
    this.materials.add(material);
    return material;
  }

  tex<T extends THREE.Texture>(texture: T): T {
    this.textures.add(texture);
    return texture;
  }

  dispose(): void {
    for (const batch of this.batches) batch.dispose();
    this.batches.clear();
    this.badges.clear();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    for (const texture of this.textures) texture.dispose();
    this.geometries.clear();
    this.materials.clear();
    this.textures.clear();
  }
}

export interface SharedAssets {
  shadowGeo: THREE.CircleGeometry;
  shadowMat: THREE.MeshBasicMaterial;
  charTorsoGeo: THREE.BoxGeometry;
  charHeadGeo: THREE.BoxGeometry;
  charHairGeo: THREE.BoxGeometry;
  charArmGeo: THREE.BoxGeometry;
  charLegGeo: THREE.BoxGeometry;
  charShoeGeo: THREE.BoxGeometry;
  haloGeo: THREE.RingGeometry;
  sparkleGeo: THREE.OctahedronGeometry;
  alertGeo: THREE.OctahedronGeometry;
  skinMats: THREE.MeshLambertMaterial[];
  hairMats: THREE.MeshLambertMaterial[];
  shirtMats: THREE.MeshLambertMaterial[];
  trouserMat: THREE.MeshLambertMaterial;
  shoeMat: THREE.MeshLambertMaterial;
  officerShirtMat: THREE.MeshLambertMaterial;
  lanyardMat: THREE.MeshLambertMaterial;
  outcomeHaloMats: Record<Outcome, THREE.MeshBasicMaterial>;
  celebrateRingMat: THREE.MeshBasicMaterial;
  distressRingMat: THREE.MeshBasicMaterial;
  distressAlertMat: THREE.MeshLambertMaterial;
  sparkleMats: THREE.MeshBasicMaterial[];
}

export function createSharedAssets(reg: ResourceRegistry): SharedAssets {
  const shadowGeo = reg.geo(new THREE.CircleGeometry(1, 20));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = reg.mat(
    new THREE.MeshBasicMaterial({
      color: worldPalette.shadow.hex,
      transparent: true,
      opacity: worldShadowAlpha + 0.08,
      depthWrite: false,
    }),
  );

  const charTorsoGeo = reg.geo(new THREE.BoxGeometry(0.54, 0.64, 0.30));
  const charHeadGeo = reg.geo(new THREE.BoxGeometry(0.38, 0.38, 0.38));
  const charHairGeo = reg.geo(new THREE.BoxGeometry(0.41, 0.16, 0.41));
  const charArmGeo = reg.geo(new THREE.BoxGeometry(0.16, 0.56, 0.18));
  charArmGeo.translate(0, -0.24, 0);
  const charLegGeo = reg.geo(new THREE.BoxGeometry(0.20, 0.64, 0.22));
  charLegGeo.translate(0, -0.32, 0);
  const charShoeGeo = reg.geo(new THREE.BoxGeometry(0.21, 0.12, 0.30));
  charShoeGeo.translate(0, -0.62, -0.04);

  const haloGeo = reg.geo(new THREE.RingGeometry(0.56, 0.78, 24));
  haloGeo.rotateX(-Math.PI / 2);

  const sparkleGeo = reg.geo(new THREE.OctahedronGeometry(0.12, 0));
  const alertGeo = reg.geo(new THREE.OctahedronGeometry(0.26, 0));

  const skinMats = worldPalette.skin.map((c) => reg.mat(new THREE.MeshLambertMaterial({ color: c.hex })));
  const hairMats = worldPalette.hair.map((c) => reg.mat(new THREE.MeshLambertMaterial({ color: c.hex })));
  const shirtMats = worldPalette.clothing.map((c) => reg.mat(new THREE.MeshLambertMaterial({ color: c.hex })));
  const trouserMat = reg.mat(new THREE.MeshLambertMaterial({ color: 0x334155 }));
  const shoeMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.ink.hex }));
  const officerShirtMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.officerShirt.hex }));
  const lanyardMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.officerLanyard.hex }));

  const outcomeHaloMats: Record<Outcome, THREE.MeshBasicMaterial> = {
    eligible: reg.mat(new THREE.MeshBasicMaterial({ color: statusPalette.helped.hex, transparent: true, opacity: 0.72, depthWrite: false })),
    blocked: reg.mat(new THREE.MeshBasicMaterial({ color: statusPalette.blocked.hex, transparent: true, opacity: 0.80, depthWrite: false })),
    unclear: reg.mat(new THREE.MeshBasicMaterial({ color: statusPalette.unclear.hex, transparent: true, opacity: 0.78, depthWrite: false })),
    not_covered: reg.mat(new THREE.MeshBasicMaterial({ color: statusPalette.notCovered.hex, transparent: true, opacity: 0.55, depthWrite: false })),
  };

  const celebrateRingMat = reg.mat(new THREE.MeshBasicMaterial({ color: statusPalette.helped.hex, transparent: true, opacity: 0.9, depthWrite: false }));
  const distressRingMat = reg.mat(new THREE.MeshBasicMaterial({ color: statusPalette.newlyBlocked.hex, transparent: true, opacity: 0.9, depthWrite: false }));
  const distressAlertMat = reg.mat(new THREE.MeshLambertMaterial({ color: statusPalette.newlyBlocked.hex, emissive: 0x55110a }));
  const sparkleMats = reactionPalette.celebrate.slice(0, 3).map((c) => reg.mat(new THREE.MeshBasicMaterial({ color: c.hex })));

  return {
    shadowGeo,
    shadowMat,
    charTorsoGeo,
    charHeadGeo,
    charHairGeo,
    charArmGeo,
    charLegGeo,
    charShoeGeo,
    haloGeo,
    sparkleGeo,
    alertGeo,
    skinMats,
    hairMats,
    shirtMats,
    trouserMat,
    shoeMat,
    officerShirtMat,
    lanyardMat,
    outcomeHaloMats,
    celebrateRingMat,
    distressRingMat,
    distressAlertMat,
    sparkleMats,
  };
}

/** Adds warm bright Malaysian tropical afternoon lighting, sky dome, and soft horizon fog. */
export function buildSkyAndLighting(scene: THREE.Scene, reg: ResourceRegistry, center: { x: number; z: number }): void {
  scene.background = new THREE.Color('#BFE0F5');
  scene.fog = new THREE.Fog('#DCEEFB', 80, 215);

  // Vertex-colored sunny tropical sky dome (azure zenith -> airy pastel horizon)
  const skyGeo = reg.geo(new THREE.SphereGeometry(260, 24, 16));
  const posAttr = skyGeo.getAttribute('position');
  if (posAttr) {
    const colors = new Float32Array(posAttr.count * 3);
    const zenith = new THREE.Color('#5AA6E6');
    const mid = new THREE.Color('#A8D8F7');
    const horizon = new THREE.Color('#EFF7FC');
    const tmp = new THREE.Color();

    for (let i = 0; i < posAttr.count; i += 1) {
      const ny = Math.max(0, posAttr.getY(i) / 260);
      if (ny < 0.25) tmp.copy(horizon).lerp(mid, ny / 0.25);
      else tmp.copy(mid).lerp(zenith, (ny - 0.25) / 0.75);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  const skyMat = reg.mat(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.position.set(center.x, 0, center.z);
  scene.add(skyMesh);

  // Warm tropical sun disc high in the northern-eastern sky
  const sunGeo = reg.geo(new THREE.CircleGeometry(14, 24));
  const sunMat = reg.mat(new THREE.MeshBasicMaterial({ color: 0xfff8dc, fog: false }));
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.position.set(center.x + 85, 115, center.z - 150);
  sunMesh.lookAt(center.x, 0, center.z);
  scene.add(sunMesh);

  const hemi = new THREE.HemisphereLight(0xe4f3ff, 0xffebcb, 1.38);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4dd, 1.85);
  sun.position.set(55, 85, 68);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xcbe2ff, 0.45);
  fill.position.set(-50, 40, -60);
  scene.add(fill);
}

/** Paints the entire town's asphalt avenues, lane lines, crosswalks, pavements, plazas, lawns and ponds onto a crisp ground plane. */
export function buildGround(scene: THREE.Scene, layout: WorldLayout, reg: ResourceRegistry): void {
  const pxPerTile = 32;
  const cw = layout.cols * pxPerTile;
  const ch = layout.rows * pxPerTile;
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    for (let r = 0; r < layout.rows; r += 1) {
      const row = layout.tiles[r];
      if (!row) continue;
      for (let c = 0; c < layout.cols; c += 1) {
        const tile = row[c] ?? TILES.grass;
        const x = c * pxPerTile;
        const y = r * pxPerTile;

        if (tile === TILES.road || tile === TILES.roadLineH || tile === TILES.roadLineV) {
          ctx.fillStyle = worldPalette.road.css;
          ctx.fillRect(x, y, pxPerTile, pxPerTile);
          // White dashed centre lines
          if (tile === TILES.roadLineH) {
            ctx.fillStyle = worldPalette.roadLine.css;
            ctx.fillRect(x + 3, y + pxPerTile / 2 - 1, 10, 2);
          } else if (tile === TILES.roadLineV) {
            ctx.fillStyle = worldPalette.roadLine.css;
            ctx.fillRect(x + pxPerTile / 2 - 1, y + 3, 2, 10);
          }
          // Malaysian yellow road edge accents along pavement borders
          const topTile = layout.tiles[r - 1]?.[c];
          const botTile = layout.tiles[r + 1]?.[c];
          const leftTile = row[c - 1];
          const rightTile = row[c + 1];
          ctx.fillStyle = worldPalette.roadEdge.css;
          if (topTile === TILES.pavement) ctx.fillRect(x, y + 1, pxPerTile, 1.5);
          if (botTile === TILES.pavement) ctx.fillRect(x, y + pxPerTile - 2.5, pxPerTile, 1.5);
          if (leftTile === TILES.pavement) ctx.fillRect(x + 1, y, 1.5, pxPerTile);
          if (rightTile === TILES.pavement) ctx.fillRect(x + pxPerTile - 2.5, y, 1.5, pxPerTile);
        } else if (tile === TILES.pavement) {
          ctx.fillStyle = worldPalette.pavement.css;
          ctx.fillRect(x, y, pxPerTile, pxPerTile);
          ctx.strokeStyle = worldPalette.kerb.css;
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, pxPerTile - 1, pxPerTile - 1);
        } else if (tile === TILES.plaza) {
          ctx.fillStyle = worldPalette.plaza.css;
          ctx.fillRect(x, y, pxPerTile, pxPerTile);
          ctx.strokeStyle = worldPalette.kerb.css;
          ctx.lineWidth = 0.8;
          ctx.strokeRect(x + 0.5, y + 0.5, pxPerTile / 2, pxPerTile / 2);
          ctx.strokeRect(x + pxPerTile / 2 + 0.5, y + pxPerTile / 2 + 0.5, pxPerTile / 2 - 1, pxPerTile / 2 - 1);
        } else if (tile === TILES.path) {
          ctx.fillStyle = worldPalette.laterite.css;
          ctx.fillRect(x, y, pxPerTile, pxPerTile);
        } else if (tile === TILES.water) {
          ctx.fillStyle = worldPalette.water.css;
          ctx.fillRect(x, y, pxPerTile, pxPerTile);
          ctx.fillStyle = worldPalette.waterDeep.css;
          ctx.fillRect(x + 2, y + 5, 7, 1.5);
          ctx.fillRect(x + 7, y + 11, 6, 1.5);
        } else {
          ctx.fillStyle = (r + c) % 2 === 0 ? worldPalette.grass.css : '#94C272';
          ctx.fillRect(x, y, pxPerTile, pxPerTile);
          ctx.fillStyle = worldPalette.grassShade.css;
          ctx.fillRect(x + 3, y + 4, 2, 2);
          ctx.fillRect(x + 11, y + 10, 2, 2);
        }
      }
    }

    // Add zebra crosswalks on the civic block road entrances for crisp urban polish
    const civic = layout.blocks.find((b) => b.kind === 'civic');
    if (civic) {
      const bx = Math.round(civic.rect.x / TILE);
      const by = Math.round(civic.rect.y / TILE);
      ctx.fillStyle = worldPalette.roadLine.css;
      // Southern civic entrance crosswalk
      for (let i = 0; i < 6; i += 1) {
        ctx.fillRect((bx + 7.5 + i * 0.5) * pxPerTile, (by + 14.3) * pxPerTile, 4, pxPerTile * 1.4);
      }
      // Civic boulevard subtle stone border stripes leading toward Aid Office
      ctx.fillStyle = '#D8CEB9';
      ctx.fillRect((bx + 7) * pxPerTile, (by + 6) * pxPerTile, 3, 8 * pxPerTile);
      ctx.fillRect((bx + 11) * pxPerTile - 3, (by + 6) * pxPerTile, 3, 8 * pxPerTile);
      // Paint the veranda shade once, so it costs nothing during a walk.
      ctx.fillStyle = worldPalette.shadow.css;
      ctx.globalAlpha = worldShadowAlpha;
      ctx.fillRect((bx + 5) * pxPerTile, (by + 5) * pxPerTile, 8 * pxPerTile, 0.42 * pxPerTile);
      ctx.globalAlpha = 1;
    }
  }

  const texture = reg.tex(new THREE.CanvasTexture(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.magFilter = THREE.LinearFilter;

  const worldW = layout.width * WORLD_SCALE;
  const worldH = layout.height * WORLD_SCALE;

  // Vast surrounding tropical horizon lawn so the world edge never looks like a floating void
  const surroundGeo = reg.geo(new THREE.PlaneGeometry(worldW + 320, worldH + 320));
  surroundGeo.rotateX(-Math.PI / 2);
  const surroundMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.grassShade.hex }));
  const surround = new THREE.Mesh(surroundGeo, surroundMat);
  surround.position.set(worldW / 2, -0.06, worldH / 2);
  scene.add(surround);

  const groundGeo = reg.geo(new THREE.PlaneGeometry(worldW, worldH));
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = reg.mat(new THREE.MeshLambertMaterial({ map: texture }));
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.set(worldW / 2, 0, worldH / 2);
  scene.add(ground);

  // Subtle raised 3D stone kerb rims on city blocks (except central civic driveway gap)
  const kerbMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.kerb.hex }));
  for (const block of layout.blocks) {
    if (block.kind === 'civic') continue;
    const bw = block.rect.w * WORLD_SCALE;
    const bh = block.rect.h * WORLD_SCALE;
    const cx = (block.rect.x + block.rect.w / 2) * WORLD_SCALE;
    const cz = (block.rect.y + block.rect.h / 2) * WORLD_SCALE;
    const slabGeo = reg.geo(new THREE.BoxGeometry(bw, 0.10, bh));
    const slab = new THREE.Mesh(slabGeo, kerbMat);
    slab.position.set(cx, -0.02, cz);
    scene.add(slab);
  }

  // Stone coping around civic ponds
  const copingMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.pavement.hex }));
  for (const pond of layout.ponds) {
    const pw = pond.w * WORLD_SCALE;
    const ph = pond.h * WORLD_SCALE;
    const cx = (pond.x + pond.w / 2) * WORLD_SCALE;
    const cz = (pond.y + pond.h / 2) * WORLD_SCALE;
    const rimGeo = reg.geo(new THREE.BoxGeometry(pw + 0.5, 0.22, ph + 0.5));
    const rim = new THREE.Mesh(rimGeo, copingMat);
    rim.position.set(cx, 0.08, cz);
    scene.add(rim);
    const waterGeo = reg.geo(new THREE.PlaneGeometry(pw - 0.2, ph - 0.2));
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.water.hex }));
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.set(cx, 0.20, cz);
    scene.add(water);
  }
}

/** Creates a crisp signboard texture with Civic Zero typography and optional heart emblem. */
function makeSignTexture(
  reg: ResourceRegistry,
  title: string,
  subtitle: string,
  bgHex: string,
  textHex: string,
  withHeart = false,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 500, 116);

    let textStartX = 256;
    if (withHeart) {
      // Crisp white medallion with red civic heart emblem on left side
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(72, 64, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#D9382E';
      ctx.beginPath();
      ctx.arc(59, 55, 13, 0, Math.PI * 2);
      ctx.arc(85, 55, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(47, 60);
      ctx.lineTo(97, 60);
      ctx.lineTo(72, 88);
      ctx.closePath();
      ctx.fill();
      textStartX = 292;
    }

    ctx.fillStyle = textHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Longer names shrink to fit the board instead of running off its edges.
    const room = withHeart ? 2 * (512 - textStartX - 18) : 464;
    const fit = (text: string, size: number, weight: string) => {
      let px = size;
      ctx.font = `${weight} ${px}px system-ui, -apple-system, sans-serif`;
      while (px > 14 && ctx.measureText(text).width > room) {
        px -= 2;
        ctx.font = `${weight} ${px}px system-ui, -apple-system, sans-serif`;
      }
    };
    fit(title, 38, 'bold');
    ctx.fillText(title, textStartX, 48);
    fit(subtitle, 22, '600');
    ctx.globalAlpha = 0.88;
    ctx.fillText(subtitle, textStartX, 90);
  }
  const tex = reg.tex(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Creates a cheerful red-and-cream striped market awning texture. */
function makeStripedAwningTexture(reg: ResourceRegistry): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const stripeW = 32;
    for (let i = 0; i < 8; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#D8433A' : '#FFF7E8';
      ctx.fillRect(i * stripeW, 0, stripeW, 128);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, 108, 256, 20);
  }
  const tex = reg.tex(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** The words on one building's sign: its English name above its Bahasa Malaysia name. */
export interface BuildingSign { title: string; subtitle: string }

/** Each kind's sign board colour, all carrying white lettering at 4.5:1 or more. */
const SIGN_COLOURS: Record<LandmarkKind, string> = {
  aidOffice: '#0B4F9C',
  assessment: '#0E6670',
  registry: '#7A2E46',
  documents: '#33507A',
  payment: '#1B6E3F',
  market: '#B8553A',
  service: '#5B3E8E',
};

type SideBuilder = (group: THREE.Group, depth: number, along: number, sign: THREE.Mesh, reg: ResourceRegistry) => void;

/**
 * Builds every civic building the policy's journeys use: the grand hall at the head of the plaza, and a building of
 * its own kind at each side place. Signs carry each building's English and Bahasa Malaysia names from story/strings.
 */
export function buildLandmarks(
  scene: THREE.Scene,
  layout: WorldLayout,
  signs: Record<LandmarkKind, BuildingSign>,
  reg: ResourceRegistry,
): void {
  for (const landmark of layout.landmarks) {
    const sign = signs[landmark.kind];
    const colour = SIGN_COLOURS[landmark.kind];
    if (landmark.grand) buildGrandHall(scene, landmark, sign, colour, reg);
    else buildSideBuilding(scene, landmark, sign, colour, reg);
  }
}

/** A sign board mesh of the given size with a building's two names. */
function signBoard(reg: ResourceRegistry, sign: BuildingSign, colour: string, width: number, height: number, withHeart = false): THREE.Mesh {
  const texture = makeSignTexture(reg, sign.title.toUpperCase(), sign.subtitle.toUpperCase(), colour, '#FFFFFF', withHeart);
  return new THREE.Mesh(reg.geo(new THREE.PlaneGeometry(width, height)), reg.mat(new THREE.MeshBasicMaterial({ map: texture })));
}

/** The grand hall at the head of the plaza: a two-storey civic hall with a front colonnade and a tiered hip roof in its kind's colour. */
function buildGrandHall(scene: THREE.Scene, landmark: LandmarkLayout, sign: BuildingSign, colour: string, reg: ResourceRegistry): void {
  const w = landmark.rect.w * WORLD_SCALE;
  const d = landmark.rect.h * WORLD_SCALE;
  const cx = (landmark.rect.x + landmark.rect.w / 2) * WORLD_SCALE;
  const cz = (landmark.rect.y + landmark.rect.h / 2) * WORLD_SCALE;

  const group = new THREE.Group();
  group.position.set(cx, 0, cz);
  // Built facing south (+Z); turned to face the way its front faces.
  group.rotation.y = landmark.facing - Math.PI;

  const wallMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.civicWall.hex }));
  const roofMat = reg.mat(new THREE.MeshLambertMaterial({ color: new THREE.Color(colour) }));
  const trimMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.pavement.hex }));
  const glassMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.windowGlass.hex }));
  const goldMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.officerLanyard.hex }));

  // Contact shadow & grand raised plinth steps
  const stepMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.plaza.hex }));
  const plinth = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w + 1.2, 0.45, d + 1.4)), stepMat);
  plinth.position.y = 0.225;
  group.add(plinth);

  // Main two-storey civic hall body (recessed slightly at front for five-foot-way colonnade)
  const mainBody = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w - 0.8, 7.6, d - 2.6)), wallMat);
  mainBody.position.set(0, 4.25, -0.9);
  group.add(mainBody);

  // Upper facade overhang above front colonnade
  const upperOverhang = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w - 0.6, 3.6, 2.6)), wallMat);
  upperOverhang.position.set(0, 6.25, d / 2 - 1.5);
  group.add(upperOverhang);

  // Colonnade pillars along the front veranda
  const pillarGeo = reg.geo(new THREE.BoxGeometry(0.55, 4.1, 0.55));
  for (let i = -3; i <= 3; i += 1) {
    if (i === 0) continue;
    const pillar = new THREE.Mesh(pillarGeo, trimMat);
    pillar.position.set(i * 4.2, 2.45, d / 2 - 0.55);
    group.add(pillar);
  }

  // Roof cornice & tiered Malaysian civic hip roof in the kind's colour
  const cornice = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w + 0.4, 1.35, d + 0.4)), roofMat);
  cornice.position.set(0, 8.6, -0.1);
  group.add(cornice);

  const upperRoofGeo = reg.geo(new THREE.ConeGeometry(Math.min(w, d) * 0.72, 3.4, 4));
  upperRoofGeo.rotateY(Math.PI / 4);
  const upperRoof = new THREE.Mesh(upperRoofGeo, roofMat);
  upperRoof.scale.set((w / Math.min(w, d)) * 0.94, 1, 0.86);
  upperRoof.position.set(0, 10.9, -0.1);
  group.add(upperRoof);

  // Prominent front signboard; the aid office's carries the red and white heart emblem
  const board = signBoard(reg, sign, colour, GRAND_SIGN.width, GRAND_SIGN.height, landmark.kind === 'aidOffice');
  board.position.set(0, GRAND_SIGN.y, d / 2 - 0.16);
  group.add(board);

  // Glowing golden-framed front entrance portal
  const doorFrame = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(4.4, 3.3, 0.35)), goldMat);
  doorFrame.position.set(0, 2.05, d / 2 - 2.25);
  group.add(doorFrame);
  const doorGlass = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(3.8, 3.0, 0.42)), glassMat);
  doorGlass.position.set(0, 1.95, d / 2 - 2.22);
  group.add(doorGlass);

  // Symmetrical front window bays
  const winGeo = reg.geo(new THREE.BoxGeometry(2.2, 1.9, 0.25));
  for (const wx of [-11, -7.2, 7.2, 11]) {
    const win1 = new THREE.Mesh(winGeo, glassMat);
    win1.position.set(wx, 2.4, d / 2 - 2.15);
    group.add(win1);
    const win2 = new THREE.Mesh(winGeo, glassMat);
    win2.position.set(Math.sign(wx) * (Math.abs(wx) + 1.6), 6.1, d / 2 - 0.18);
    group.add(win2);
  }

  // Flowering hibiscus planter boxes flanking the steps
  const boxMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.roofClay.hex }));
  const leafMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.canopy.hex }));
  const flowerMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.hibiscus.hex }));
  for (const px of [-3.8, 3.8]) {
    const planter = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(2.0, 0.7, 1.1)), boxMat);
    planter.position.set(px, 0.65, d / 2 + 0.3);
    group.add(planter);
    const bush = new THREE.Mesh(reg.geo(new THREE.DodecahedronGeometry(0.65, 0)), leafMat);
    bush.position.set(px, 1.25, d / 2 + 0.3);
    group.add(bush);
    const bloom = new THREE.Mesh(reg.geo(new THREE.SphereGeometry(0.18, 8, 8)), flowerMat);
    bloom.position.set(px + 0.25, 1.55, d / 2 + 0.55);
    group.add(bloom);
  }

  scene.add(group);
}

/**
 * A side building of the plaza. Each is built round the origin with its front and sign facing west (-X), `depth`
 * deep along X and `along` long down the front, then turned to face the way its place faces.
 */
function buildSideBuilding(scene: THREE.Scene, landmark: LandmarkLayout, sign: BuildingSign, colour: string, reg: ResourceRegistry): void {
  const { rect, facing } = landmark;
  const sideways = Math.abs(Math.sin(facing)) > 0.5;
  const depth = (sideways ? rect.w : rect.h) * WORLD_SCALE;
  const along = (sideways ? rect.h : rect.w) * WORLD_SCALE;
  const group = new THREE.Group();
  group.position.set((rect.x + rect.w / 2) * WORLD_SCALE, 0, (rect.y + rect.h / 2) * WORLD_SCALE);
  group.rotation.y = facing - Math.PI / 2;

  const board = signBoard(reg, sign, colour, Math.min(SIDE_SIGN.width, along - 0.4), SIDE_SIGN.height, landmark.kind === 'aidOffice');
  board.rotation.y = -Math.PI / 2;
  SIDE_BUILDERS[landmark.kind](group, depth, along, board, reg);
  scene.add(group);
}

const SIDE_BUILDERS: Record<LandmarkKind, SideBuilder> = {
  aidOffice: buildSmallAidOffice,
  assessment: buildAssessmentOffice,
  registry: buildRegistrationOffice,
  documents: buildDocumentsPavilion,
  payment: buildPaymentKiosk,
  market: buildMarketPasar,
  service: buildServiceCentre,
};

/** Aid office: a white civic hall with a Signboard-blue hip roof, a front colonnade and the heart sign. */
function buildSmallAidOffice(group: THREE.Group, w: number, d: number, sign: THREE.Mesh, reg: ResourceRegistry): void {
  const wallMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.civicWall.hex }));
  const blueMat = reg.mat(new THREE.MeshLambertMaterial({ color: 0x0b4f9c }));
  const trimMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.pavement.hex }));
  const glassMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.windowGlass.hex }));

  const plinth = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w + 0.6, 0.35, d + 0.6)), trimMat);
  plinth.position.y = 0.175;
  group.add(plinth);
  const body = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w - 1.8, 5.2, d - 0.8)), wallMat);
  body.position.set(0.7, 2.95, 0);
  group.add(body);
  const cornice = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w + 0.2, 0.7, d + 0.2)), blueMat);
  cornice.position.set(0, 5.75, 0);
  group.add(cornice);
  const roofGeo = reg.geo(new THREE.ConeGeometry(Math.max(w, d) * 0.7, 2.4, 4));
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeo, blueMat);
  roof.scale.set((w / Math.max(w, d)) * 1.02, 1, 1.02);
  roof.position.set(0, 7.3, 0);
  group.add(roof);
  for (const pz of [-d / 2 + 0.7, -d / 6, d / 6, d / 2 - 0.7]) {
    const pillar = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(0.45, 5.0, 0.45)), trimMat);
    pillar.position.set(-w / 2 + 0.5, 2.85, pz);
    group.add(pillar);
  }
  const door = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(0.3, 2.8, 2.6)), glassMat);
  door.position.set(-w / 2 + 1.75, 1.75, 0);
  group.add(door);
  sign.position.set(-w / 2 - 0.05, 4.55, 0);
  group.add(sign);
}

/** Assessment office: a cream two-storey office with teal louvre bands, a flat roof and a glass entrance. */
function buildAssessmentOffice(group: THREE.Group, w: number, d: number, sign: THREE.Mesh, reg: ResourceRegistry): void {
  const wallMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.shopCream.hex }));
  const tealMat = reg.mat(new THREE.MeshLambertMaterial({ color: 0x0e6670 }));
  const trimMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.pavement.hex }));
  const glassMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.windowGlass.hex }));

  const base = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w + 0.5, 0.3, d + 0.5)), trimMat);
  base.position.y = 0.15;
  group.add(base);
  const body = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w - 1.2, 7.4, d - 0.6)), wallMat);
  body.position.set(0.4, 3.85, 0);
  group.add(body);
  // Horizontal teal louvre bands across the front, one per storey
  for (const y of [2.9, 6.1]) {
    const band = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(0.4, 0.5, d - 0.4)), tealMat);
    band.position.set(-w / 2 + 0.6, y, 0);
    group.add(band);
  }
  // Flat roof with a parapet
  const parapet = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w - 0.8, 0.7, d - 0.2)), tealMat);
  parapet.position.set(0.4, 7.9, 0);
  group.add(parapet);
  // Upper ribbon window and glass entrance
  const ribbon = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(0.25, 1.3, d - 2.0)), glassMat);
  ribbon.position.set(-w / 2 + 0.75, 4.9, 0);
  group.add(ribbon);
  const door = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(0.25, 2.4, 2.4)), glassMat);
  door.position.set(-w / 2 + 0.75, 1.5, 0);
  group.add(door);
  // Entrance canopy
  const canopy = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(1.6, 0.2, 3.4)), tealMat);
  canopy.position.set(-w / 2 + 0.1, 2.85, 0);
  group.add(canopy);
  sign.position.set(-w / 2 + 0.38, 6.1, 0);
  sign.scale.set(1, 0.9, 1);
  group.add(sign);
}

/** Registration office: a pale civic building with a white-columned portico under a maroon gable, and a flagpole. */
function buildRegistrationOffice(group: THREE.Group, w: number, d: number, sign: THREE.Mesh, reg: ResourceRegistry): void {
  const wallMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.shopSky.hex }));
  const roofMat = reg.mat(new THREE.MeshLambertMaterial({ color: 0x7a2e46 }));
  const whiteMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.civicWall.hex }));
  const glassMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.windowGlass.hex }));
  const flagMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.officerLanyard.hex }));

  const base = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w + 0.5, 0.4, d + 0.5)), whiteMat);
  base.position.y = 0.2;
  group.add(base);
  const body = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w - 2.0, 5.0, d - 0.6)), wallMat);
  body.position.set(0.8, 2.9, 0);
  group.add(body);
  // Gable roof running front to back, with a white pediment over the portico
  const slopeGeo = reg.geo(new THREE.BoxGeometry(w + 0.6, 0.24, d * 0.6));
  for (const side of [-1, 1]) {
    const slope = new THREE.Mesh(slopeGeo, roofMat);
    slope.position.set(0, 6.25, side * d * 0.24);
    slope.rotation.x = side * 0.42;
    group.add(slope);
  }
  const gable = new THREE.Shape();
  gable.moveTo(-d / 2 + 0.3, 0);
  gable.lineTo(d / 2 - 0.3, 0);
  gable.lineTo(0, 2.0);
  gable.closePath();
  const pedimentGeo = reg.geo(new THREE.ShapeGeometry(gable));
  pedimentGeo.rotateY(-Math.PI / 2);
  const pediment = new THREE.Mesh(pedimentGeo, whiteMat);
  pediment.position.set(-w / 2 + 0.3, 5.75, 0);
  group.add(pediment);
  // Portico columns
  for (const pz of [-d / 2 + 1.0, -d / 6, d / 6, d / 2 - 1.0]) {
    const column = new THREE.Mesh(reg.geo(new THREE.CylinderGeometry(0.28, 0.32, 5.0, 10)), whiteMat);
    column.position.set(-w / 2 + 0.6, 2.9, pz);
    group.add(column);
  }
  const lintel = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(1.2, 0.6, d - 0.4)), whiteMat);
  lintel.position.set(-w / 2 + 0.6, 5.5, 0);
  group.add(lintel);
  const door = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(0.25, 2.6, 2.2)), glassMat);
  door.position.set(-w / 2 + 2.05, 1.7, 0);
  group.add(door);
  // Flagpole beside the portico
  const pole = new THREE.Mesh(reg.geo(new THREE.CylinderGeometry(0.06, 0.08, 9, 8)), whiteMat);
  pole.position.set(-w / 2 - 0.4, 4.5, d / 2 + 0.2);
  group.add(pole);
  const flag = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(0.06, 0.9, 1.6)), flagMat);
  flag.position.set(-w / 2 - 0.4, 8.4, d / 2 + 1.0);
  group.add(flag);
  sign.position.set(-w / 2 + 0.1, 4.2, 0);
  sign.scale.set(0.95, 0.85, 1);
  group.add(sign);
}

/** Documents counter: a butter-cream pavilion with a clay-tile roof, a five-foot veranda and a service window. */
function buildDocumentsPavilion(group: THREE.Group, w: number, d: number, sign: THREE.Mesh, reg: ResourceRegistry): void {
  const wallMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.shopButter.hex }));
  const roofMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.roofClay.hex }));
  const timberMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.timberDark.hex }));
  const counterMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.civicWall.hex }));
  const shutterMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.shutter.hex }));

  const base = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w + 0.5, 0.3, d + 0.5)), counterMat);
  base.position.y = 0.15;
  group.add(base);

  const body = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w - 1.4, 4.6, d - 0.8)), wallMat);
  body.position.set(0.5, 2.6, 0);
  group.add(body);

  // Terracotta pitched roof overhanging the counter veranda
  const roofGeo = reg.geo(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 2.6, 4));
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.scale.set(0.95, 1, (d / Math.max(w, d)) * 1.05);
  roof.position.set(0, 6.2, 0);
  group.add(roof);

  // Veranda timber posts + service counter on the front
  for (const pz of [-d / 2 + 0.8, 0, d / 2 - 0.8]) {
    const post = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(0.32, 4.5, 0.32)), timberMat);
    post.position.set(-w / 2 + 0.4, 2.55, pz);
    group.add(post);
  }
  const desk = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(1.1, 1.15, d - 2.4)), counterMat);
  desk.position.set(-w / 2 + 0.9, 0.88, 0);
  group.add(desk);

  // Teal louvred shutters framing the service window
  for (const sz of [-2.4, 2.4]) {
    const shutter = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(0.18, 1.8, 0.9)), shutterMat);
    shutter.position.set(-w / 2 + 1.2, 2.5, sz);
    group.add(shutter);
  }

  sign.position.set(-w / 2 + 0.2, 4.45, 0);
  group.add(sign);
}

/** Payment counter: a mint & cream kiosk with a sloped canopy roof and a glass service window. */
function buildPaymentKiosk(group: THREE.Group, w: number, d: number, sign: THREE.Mesh, reg: ResourceRegistry): void {
  const wallMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.shopMint.hex }));
  const creamMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.shopCream.hex }));
  const greenMat = reg.mat(new THREE.MeshLambertMaterial({ color: 0x1b6e3f }));
  const glassMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.windowGlass.hex }));

  const base = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w + 0.4, 0.28, d + 0.4)), creamMat);
  base.position.y = 0.14;
  group.add(base);

  const body = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w - 1.2, 4.2, d - 0.8)), wallMat);
  body.position.set(0.4, 2.38, 0);
  group.add(body);

  // Sloped modern civic canopy roof
  const canopy = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w + 1.0, 0.5, d + 0.8)), greenMat);
  canopy.position.set(-0.2, 4.75, 0);
  canopy.rotation.z = 0.08;
  group.add(canopy);

  // Service glass window & counter ledge on the front
  const win = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(0.24, 1.5, d - 3.0)), glassMat);
  win.position.set(-w / 2 + 1.05, 2.55, 0);
  group.add(win);
  const ledge = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(0.9, 0.22, d - 2.6)), creamMat);
  ledge.position.set(-w / 2 + 0.75, 1.65, 0);
  group.add(ledge);

  sign.position.set(-w / 2 - 0.8, 4.75, 0);
  sign.scale.set(0.92, 0.92, 1);
  group.add(sign);
}

/** Market: an open-air Malaysian pasar with a red-and-cream striped awning and produce stalls. */
function buildMarketPasar(group: THREE.Group, w: number, d: number, sign: THREE.Mesh, reg: ResourceRegistry): void {
  const timberMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.timber.hex }));
  const floorMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.plaza.hex }));
  const awningTex = makeStripedAwningTexture(reg);
  const awningMat = reg.mat(new THREE.MeshLambertMaterial({ map: awningTex, side: THREE.DoubleSide }));

  const floor = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w + 0.4, 0.22, d + 0.4)), floorMat);
  floor.position.y = 0.11;
  group.add(floor);

  // Open timber market posts
  const postGeo = reg.geo(new THREE.BoxGeometry(0.32, 4.0, 0.32));
  for (const px of [-w / 2 + 0.5, w / 2 - 0.5]) {
    for (const pz of [-d / 2 + 0.6, 0, d / 2 - 0.6]) {
      const post = new THREE.Mesh(postGeo, timberMat);
      post.position.set(px, 2.1, pz);
      group.add(post);
    }
  }

  // Two pitched striped awning slopes forming a classic Malaysian pasar roof
  const slopeGeo = reg.geo(new THREE.BoxGeometry(w * 0.62, 0.16, d + 0.8));
  const leftSlope = new THREE.Mesh(slopeGeo, awningMat);
  leftSlope.position.set(-w * 0.26, 4.55, 0);
  leftSlope.rotation.z = 0.32;
  group.add(leftSlope);
  const rightSlope = new THREE.Mesh(slopeGeo, awningMat);
  rightSlope.position.set(w * 0.26, 4.55, 0);
  rightSlope.rotation.z = -0.32;
  group.add(rightSlope);

  // Produce stalls & colorful Malaysian fruit crates (mango, lime, rambutan, papaya)
  const crateColors = [0xf2c230, 0x4c9a45, 0xd8433a, 0xf28d35];
  const tableGeo = reg.geo(new THREE.BoxGeometry(2.2, 0.9, Math.min(3.2, d / 3 - 0.4)));
  const crateGeo = reg.geo(new THREE.BoxGeometry(0.85, 0.45, 0.95));
  for (let i = 0; i < 3; i += 1) {
    const tz = -d / 3 + (i * d) / 3;
    const table = new THREE.Mesh(tableGeo, timberMat);
    table.position.set(-0.6, 0.65, tz);
    group.add(table);
    for (let j = 0; j < 2; j += 1) {
      const fruitMat = reg.mat(new THREE.MeshLambertMaterial({ color: crateColors[(i + j) % crateColors.length]! }));
      const crate = new THREE.Mesh(crateGeo, fruitMat);
      crate.position.set(-0.65, 1.32, tz - 0.55 + j * 1.1);
      group.add(crate);
    }
  }

  sign.position.set(-w / 2 - 0.25, 4.2, 0);
  group.add(sign);
}

/** Service centre: a single-storey help centre with a full glass front, a purple canopy and an information roundel. */
function buildServiceCentre(group: THREE.Group, w: number, d: number, sign: THREE.Mesh, reg: ResourceRegistry): void {
  const wallMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.shopLilac.hex }));
  const purpleMat = reg.mat(new THREE.MeshLambertMaterial({ color: 0x5b3e8e }));
  const creamMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.shopCream.hex }));
  const glassMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.windowGlass.hex }));
  const whiteMat = reg.mat(new THREE.MeshBasicMaterial({ color: worldPalette.white.hex }));

  const base = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w + 0.4, 0.3, d + 0.4)), creamMat);
  base.position.y = 0.15;
  group.add(base);
  const body = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w - 1.0, 4.4, d - 0.6)), wallMat);
  body.position.set(0.3, 2.5, 0);
  group.add(body);
  const roof = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(w - 0.6, 0.45, d)), purpleMat);
  roof.position.set(0.3, 4.9, 0);
  group.add(roof);
  // Full-height glass front with a deep canopy over it
  const glass = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(0.2, 2.8, d - 1.6)), glassMat);
  glass.position.set(-w / 2 + 0.75, 1.75, 0);
  group.add(glass);
  const canopy = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(1.8, 0.22, d - 0.6)), purpleMat);
  canopy.position.set(-w / 2 + 0.1, 3.35, 0);
  group.add(canopy);
  // Information roundel above the canopy
  const roundel = new THREE.Mesh(reg.geo(new THREE.CylinderGeometry(0.75, 0.75, 0.12, 20)), purpleMat);
  roundel.rotation.z = Math.PI / 2;
  roundel.position.set(-w / 2 + 0.45, 6.1, 0);
  group.add(roundel);
  const dot = new THREE.Mesh(reg.geo(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 10)), whiteMat);
  dot.rotation.z = Math.PI / 2;
  dot.position.set(-w / 2 + 0.38, 6.45, 0);
  group.add(dot);
  const stem = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(0.14, 0.62, 0.2)), whiteMat);
  stem.position.set(-w / 2 + 0.38, 5.95, 0);
  group.add(stem);
  sign.position.set(-w / 2 + 0.6, 4.1, 0);
  sign.scale.set(0.92, 0.8, 1);
  group.add(sign);
}

/** Builds Malaysian pastel shophouses (with five-foot verandas & clay roofs) and timber kampung houses. */
export function buildHouses(scene: THREE.Scene, houses: readonly HouseLayout[], reg: ResourceRegistry): void {
  const shopWallMats = [
    worldPalette.shopButter,
    worldPalette.shopMint,
    worldPalette.shopCoral,
    worldPalette.shopSky,
    worldPalette.shopCream,
    worldPalette.shopLilac,
  ].map((c) => reg.mat(new THREE.MeshLambertMaterial({ color: c.hex })));

  const clayRoofMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.roofClay.hex }));
  const clayDarkMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.roofClayDark.hex }));
  const timberMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.timber.hex }));
  const timberDarkMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.timberDark.hex }));
  const zincMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.zincRoof.hex }));
  const shutterMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.shutter.hex }));
  const windowMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.windowGlass.hex }));
  const verandaMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.arcadeShadow.hex }));

  // Shared reusable geometries for low memory & high FPS
  const shopBodyGeo = reg.geo(new THREE.BoxGeometry(7.2, 5.6, 6.2));
  const shopOverhangGeo = reg.geo(new THREE.BoxGeometry(7.4, 2.8, 1.4));
  const shopRoofGeo = reg.geo(new THREE.ConeGeometry(5.6, 2.2, 4));
  shopRoofGeo.rotateY(Math.PI / 4);
  const pillarGeo = reg.geo(new THREE.BoxGeometry(0.38, 2.8, 0.38));
  const winGeo = reg.geo(new THREE.BoxGeometry(1.1, 1.35, 0.16));
  const doorGeo = reg.geo(new THREE.BoxGeometry(1.3, 2.2, 0.18));

  const kampungBodyGeo = reg.geo(new THREE.BoxGeometry(6.6, 3.6, 5.8));
  const kampungBaseGeo = reg.geo(new THREE.BoxGeometry(6.8, 0.65, 6.0));
  const kampungRoofGeo = reg.geo(new THREE.ConeGeometry(5.3, 2.1, 4));
  kampungRoofGeo.rotateY(Math.PI / 4);

  for (const house of houses) {
    const cx = (house.rect.x + house.rect.w / 2) * WORLD_SCALE;
    const cz = (house.rect.y + house.rect.h / 2) * WORLD_SCALE;
    const group = new THREE.Group();
    group.position.set(cx, 0, cz);

    if (house.kampung) {
      const plinth = new THREE.Mesh(kampungBaseGeo, timberDarkMat);
      plinth.position.y = 0.325;
      group.add(plinth);
      const body = new THREE.Mesh(kampungBodyGeo, timberMat);
      body.position.y = 2.4;
      group.add(body);
      const roof = new THREE.Mesh(kampungRoofGeo, zincMat);
      roof.position.y = 5.2;
      group.add(roof);
      const door = new THREE.Mesh(doorGeo, timberDarkMat);
      door.position.set(0, 1.75, 2.94);
      group.add(door);
      for (const wx of [-2.0, 2.0]) {
        const win = new THREE.Mesh(winGeo, shutterMat);
        win.position.set(wx, 2.6, 2.94);
        group.add(win);
      }
    } else {
      const wallMat = shopWallMats[house.style % shopWallMats.length]!;
      const body = new THREE.Mesh(shopBodyGeo, wallMat);
      body.position.set(0, 2.8, -0.4);
      group.add(body);
      // Five-foot-way upper veranda overhang + pillars
      const overhang = new THREE.Mesh(shopOverhangGeo, wallMat);
      overhang.position.set(0, 4.2, 3.1);
      group.add(overhang);
      for (const px of [-3.2, 0, 3.2]) {
        const pillar = new THREE.Mesh(pillarGeo, verandaMat);
        pillar.position.set(px, 1.4, 3.6);
        group.add(pillar);
      }
      const roof = new THREE.Mesh(shopRoofGeo, house.style % 2 === 0 ? clayRoofMat : clayDarkMat);
      roof.scale.set(1.04, 1, 1.02);
      roof.position.set(0, 6.65, 0.2);
      group.add(roof);
      // Recessed door + upper shuttered windows
      const door = new THREE.Mesh(doorGeo, timberDarkMat);
      door.position.set(0, 1.1, 2.72);
      group.add(door);
      for (const wx of [-2.1, 2.1]) {
        const win = new THREE.Mesh(winGeo, windowMat);
        win.position.set(wx, 4.2, 3.82);
        group.add(win);
      }
    }
    scene.add(group);
  }
}

/** Builds stylized tropical Malaysian rain trees (layered canopies) & coconut palms + civic streetlamps. */
export function buildTreesAndLamps(
  scene: THREE.Scene,
  trees: readonly TreeLayout[],
  lamps: readonly { x: number; y: number }[],
  assets: SharedAssets,
  reg: ResourceRegistry,
): void {
  const trunkMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.trunk.hex }));
  const canopyMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.canopy.hex }));
  const canopyLightMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.canopyLight.hex }));
  const palmMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.palmFrond.hex }));

  const rainTrunkGeo = reg.geo(new THREE.CylinderGeometry(0.28, 0.44, 3.2, 7));
  const mainCanopyGeo = reg.geo(new THREE.DodecahedronGeometry(2.15, 0));
  const subCanopyGeo = reg.geo(new THREE.DodecahedronGeometry(1.45, 0));

  const palmTrunkGeo = reg.geo(new THREE.CylinderGeometry(0.18, 0.32, 5.2, 7));
  const palmFrondGeo = reg.geo(new THREE.OctahedronGeometry(1));
  palmFrondGeo.scale(0.55, 0.22, 1.9);
  palmFrondGeo.rotateX(0.17);
  palmFrondGeo.translate(0, 0.15, 1.65);

  for (const tree of trees) {
    const pos = pxToWorld(tree);
    const group = new THREE.Group();
    group.position.set(pos.x, 0, pos.z);

    const shadow = new THREE.Mesh(assets.shadowGeo, assets.shadowMat);
    shadow.scale.setScalar(2.4);
    shadow.position.y = 0.03;
    group.add(shadow);

    if (tree.variant === 0) {
      // Layered tropical rain tree
      const trunk = new THREE.Mesh(rainTrunkGeo, trunkMat);
      trunk.position.y = 1.6;
      group.add(trunk);

      const c1 = new THREE.Mesh(mainCanopyGeo, canopyMat);
      c1.scale.set(1.15, 0.78, 1.15);
      c1.position.set(0, 4.1, 0);
      group.add(c1);

      const c2 = new THREE.Mesh(subCanopyGeo, canopyLightMat);
      c2.scale.set(1.1, 0.72, 1.1);
      c2.position.set(0.95, 4.65, 0.55);
      group.add(c2);

      const c3 = new THREE.Mesh(subCanopyGeo, canopyMat);
      c3.scale.set(1.0, 0.75, 1.0);
      c3.position.set(-0.9, 3.9, -0.5);
      group.add(c3);
    } else {
      // Malaysian palm tree with arching crown
      const trunk = new THREE.Mesh(palmTrunkGeo, trunkMat);
      trunk.position.y = 2.6;
      trunk.rotation.z = 0.06;
      group.add(trunk);

      const crown = new THREE.Group();
      crown.position.set(-0.15, 5.15, 0);
      for (let i = 0; i < 6; i += 1) {
        const frond = new THREE.Mesh(palmFrondGeo, palmMat);
        frond.rotation.order = 'YXZ';
        frond.rotation.y = (i * Math.PI * 2) / 6;
        frond.rotation.x = i % 2 ? 0.18 : -0.16;
        crown.add(frond);
      }
      group.add(crown);
    }

    scene.add(group);
  }

  // Warm Malaysian civic streetlamps
  const poleMat = reg.mat(new THREE.MeshLambertMaterial({ color: 0x2c3847 }));
  const bulbMat = reg.mat(new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
  const poleGeo = reg.geo(new THREE.CylinderGeometry(0.08, 0.13, 4.6, 8));
  const capGeo = reg.geo(new THREE.ConeGeometry(0.42, 0.25, 8));
  const globeGeo = reg.geo(new THREE.SphereGeometry(0.26, 6, 4));

  for (const lamp of lamps) {
    const pos = pxToWorld(lamp);
    const group = new THREE.Group();
    group.position.set(pos.x, 0, pos.z);
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 2.3;
    group.add(pole);
    const globe = new THREE.Mesh(globeGeo, bulbMat);
    globe.position.y = 4.65;
    group.add(globe);
    const cap = new THREE.Mesh(capGeo, poleMat);
    cap.position.y = 4.92;
    group.add(cap);
    scene.add(group);
  }
}

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  halo: THREE.Mesh | null;
  alert: THREE.Mesh | null;
  sparkles: THREE.Mesh[];
}

/** Creates an articulated stylized 3D citizen or officer character facing -Z (North). */
export function createCharacterRig(
  assets: SharedAssets,
  options: { isPlayer: boolean; styleSeed: number; outcome?: Outcome },
): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const shadow = new THREE.Mesh(assets.shadowGeo, assets.shadowMat);
  shadow.scale.setScalar(0.58);
  shadow.position.y = 0.03;
  root.add(shadow);

  const skinMat = assets.skinMats[options.styleSeed % assets.skinMats.length]!;
  const hairMat = assets.hairMats[(options.styleSeed >>> 2) % assets.hairMats.length]!;
  const shirtMat = options.isPlayer
    ? assets.officerShirtMat
    : assets.shirtMats[(options.styleSeed >>> 1) % assets.shirtMats.length]!;

  // Legs pivoted at hip height (y = 0.74)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 0.74, 0);
  leftLeg.add(new THREE.Mesh(assets.charLegGeo, assets.trouserMat));
  leftLeg.add(new THREE.Mesh(assets.charShoeGeo, assets.shoeMat));
  body.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.15, 0.74, 0);
  rightLeg.add(new THREE.Mesh(assets.charLegGeo, assets.trouserMat));
  rightLeg.add(new THREE.Mesh(assets.charShoeGeo, assets.shoeMat));
  body.add(rightLeg);

  // Torso
  const torso = new THREE.Mesh(assets.charTorsoGeo, shirtMat);
  torso.position.y = 1.06;
  body.add(torso);

  // Officer yellow civic lanyard accent on player torso
  if (options.isPlayer) {
    const lanyard = new THREE.Mesh(assets.charArmGeo, assets.lanyardMat);
    lanyard.scale.set(0.55, 0.65, 0.22);
    const bag = new THREE.Mesh(assets.charHeadGeo, assets.lanyardMat);
    bag.scale.set(1, 1.08, 0.38);
    bag.position.set(0, 1.05, 0.2);
    body.add(bag);
    const flap = new THREE.Mesh(assets.charHairGeo, assets.officerShirtMat);
    flap.scale.set(1, 0.7, 0.45);
    flap.position.set(0, 1.18, 0.21);
    body.add(flap);
    lanyard.position.set(0, 1.34, -0.15);
    body.add(lanyard);
  }

  // Arms pivoted at shoulder (y = 1.32)
  const leftArm = new THREE.Mesh(assets.charArmGeo, skinMat);
  leftArm.position.set(-0.36, 1.32, 0);
  body.add(leftArm);

  const rightArm = new THREE.Mesh(assets.charArmGeo, skinMat);
  rightArm.position.set(0.36, 1.32, 0);
  body.add(rightArm);

  // Head & hair
  const head = new THREE.Mesh(assets.charHeadGeo, skinMat);
  head.position.y = 1.58;
  body.add(head);

  const hair = new THREE.Mesh(assets.charHairGeo, hairMat);
  hair.position.set(0, 1.76, 0.02);
  body.add(hair);

  // Citizen status halo + overhead warning diamond + celebration sparkles (toggled live on T!)
  let halo: THREE.Mesh | null = null;
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(assets.charHeadGeo, assets.shoeMat);
    eye.scale.set(0.11, 0.16, 0.06);
    eye.position.set(side * 0.088, 1.58, -0.19);
    body.add(eye);
    const sleeve = new THREE.Mesh(assets.charArmGeo, shirtMat);
    sleeve.scale.set(1.08, 0.43, 1.08);
    (side < 0 ? leftArm : rightArm).add(sleeve);
  }
  let alert: THREE.Mesh | null = null;
  const sparkles: THREE.Mesh[] = [];

  if (!options.isPlayer) {
    const initialMat = assets.outcomeHaloMats[options.outcome ?? 'not_covered'];
    halo = new THREE.Mesh(assets.haloGeo, initialMat);
    halo.position.y = 0.06;
    root.add(halo);

    alert = new THREE.Mesh(assets.alertGeo, assets.distressAlertMat);
    alert.position.y = 2.45;
    alert.visible = false;
    root.add(alert);

    for (let i = 0; i < 4; i += 1) {
      const sp = new THREE.Mesh(assets.sparkleGeo, assets.sparkleMats[i % assets.sparkleMats.length]!);
      sp.visible = false;
      root.add(sp);
      sparkles.push(sp);
    }
  }

  return { root, body, leftArm, rightArm, leftLeg, rightLeg, halo, alert, sparkles };
}

/** Animates character leg/arm stride swing smoothly based on walk cycle & speed. */
export function animateCharacterRig(rig: CharacterRig, walkCycle: number, speed: number, hopOffset = 0): void {
  const swing = speed > 0.15 ? Math.sin(walkCycle) * Math.min(0.65, speed * 0.085) : 0;
  rig.leftLeg.rotation.x = swing;
  rig.rightLeg.rotation.x = -swing;
  rig.leftArm.rotation.x = -swing * 0.85;
  rig.rightArm.rotation.x = swing * 0.85;
  const bob = speed > 0.15 ? Math.abs(Math.sin(walkCycle)) * 0.06 : 0;
  rig.body.position.y = bob + hopOffset;
}

export interface CarRig {
  root: THREE.Group;
  frontLeftPivot: THREE.Group;
  frontRightPivot: THREE.Group;
  wheels: THREE.Mesh[];
}

/** Creates a friendly drivable 3D Malaysian civic hatchback/sedan facing -Z (North). */
export function createCarRig(assets: SharedAssets, reg: ResourceRegistry): CarRig {
  const root = new THREE.Group();

  const bodyMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.carBlue.hex }));
  const roofMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.carWhite.hex }));
  const glassMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.carGlass.hex }));
  const bumperMat = reg.mat(new THREE.MeshLambertMaterial({ color: 0xd9e0e8 }));
  const headlightMat = reg.mat(new THREE.MeshBasicMaterial({ color: 0xfff9db }));
  const taillightMat = reg.mat(new THREE.MeshBasicMaterial({ color: 0xe03e36 }));
  const tyreMat = reg.mat(new THREE.MeshLambertMaterial({ color: worldPalette.tyre.hex }));
  const rimMat = reg.mat(new THREE.MeshLambertMaterial({ color: 0xe6ecf2 }));

  const shadow = new THREE.Mesh(assets.shadowGeo, assets.shadowMat);
  shadow.scale.set(1.65, 1, 2.75);
  shadow.position.y = 0.04;
  root.add(shadow);

  // Lower sculpted body chassis
  const chassis = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(2.1, 0.64, 4.35)), bodyMat);
  chassis.position.y = 0.68;
  root.add(chassis);

  // Warm-white cabin & roof cap
  const cabin = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(1.86, 0.58, 2.25)), roofMat);
  cabin.position.set(0, 1.24, 0.15);
  root.add(cabin);

  // Tinted windshield, rear glass, and side windows
  const frontBackGlass = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(1.72, 0.44, 2.30)), glassMat);
  frontBackGlass.position.set(0, 1.22, 0.15);
  root.add(frontBackGlass);
  const sideGlass = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(1.90, 0.40, 1.95)), glassMat);
  sideGlass.position.set(0, 1.22, 0.15);
  root.add(sideGlass);

  // Front & rear bumpers
  const bumperGeo = reg.geo(new THREE.BoxGeometry(2.14, 0.22, 0.22));
  const frontBumper = new THREE.Mesh(bumperGeo, bumperMat);
  frontBumper.position.set(0, 0.45, -2.14);
  root.add(frontBumper);
  const rearBumper = new THREE.Mesh(bumperGeo, bumperMat);
  rearBumper.position.set(0, 0.45, 2.14);
  root.add(rearBumper);

  // Headlights (-Z front) & taillights (+Z rear)
  const lightGeo = reg.geo(new THREE.BoxGeometry(0.36, 0.18, 0.08));
  for (const lx of [-0.72, 0.72]) {
    const head = new THREE.Mesh(lightGeo, headlightMat);
    head.position.set(lx, 0.74, -2.18);
    root.add(head);
    const tail = new THREE.Mesh(lightGeo, taillightMat);
    tail.position.set(lx, 0.76, 2.18);
    root.add(tail);
  }

  // 4 articulated spinning wheels (front pair inside steering pivots)
  const tyreGeo = reg.geo(new THREE.CylinderGeometry(0.38, 0.38, 0.26, 14));
  tyreGeo.rotateZ(Math.PI / 2);
  const rimGeo = reg.geo(new THREE.CylinderGeometry(0.20, 0.20, 0.28, 8));
  rimGeo.rotateZ(Math.PI / 2);

  const makeWheel = () => {
    const wheel = new THREE.Mesh(tyreGeo, tyreMat);
    wheel.add(new THREE.Mesh(rimGeo, rimMat));
    return wheel;
  };

  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-1.05, 0.38, -1.32);
  const flWheel = makeWheel();
  frontLeftPivot.add(flWheel);
  root.add(frontLeftPivot);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(1.05, 0.38, -1.32);
  const frWheel = makeWheel();
  frontRightPivot.add(frWheel);
  root.add(frontRightPivot);

  const rlWheel = makeWheel();
  rlWheel.position.set(-1.05, 0.38, 1.32);
  root.add(rlWheel);

  const rrWheel = makeWheel();
  rrWheel.position.set(1.05, 0.38, 1.32);
  root.add(rrWheel);

  return {
    root,
    frontLeftPivot,
    frontRightPivot,
    wheels: [flWheel, frWheel, rlWheel, rrWheel],
  };
}

export interface StationMarkerRig {
  root: THREE.Group;
  beam: THREE.Mesh;
  groundRing: THREE.Mesh;
  floatingRing: THREE.Mesh;
  badge: THREE.Sprite;
  beamMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  badgeMat: THREE.SpriteMaterial;
  /** The badge's full opacity for the stop's current state; the scene fades it from this near the camera. */
  badgeOpacity: number;
  stepNumber: number;
}

/** Creates a numbered badge texture for a journey stop marker. */
function makeNumberBadgeTexture(reg: ResourceRegistry, num: number, bgHex: string, textHex: string): THREE.CanvasTexture {
  const key = `${num}:${bgHex}:${textHex}`;
  const cached = reg.badges.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = '#15202E';
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = bgHex;
    ctx.beginPath();
    ctx.arc(64, 64, 50, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = textHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 58px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(num), 64, 66);
  }
  const tex = reg.tex(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  reg.badges.set(key, tex);
  return tex;
}

/** Creates a 3D journey stop waypoint with a tall translucent glowing vertical beacon beam & floating numbered ring. */
export function createStationMarker(stepNumber: number, reg: ResourceRegistry): StationMarkerRig {
  const root = new THREE.Group();

  // Tall glowing vertical beacon beam (visible down the avenue from behind the player's shoulder!)
  const beamGeo = reg.geo(new THREE.CylinderGeometry(0.15, 1.15, 3, 12, 1, true));
  beamGeo.translate(0, 1.5, 0);
  const beamMat = reg.mat(
    new THREE.MeshBasicMaterial({
      color: talkRing.inner.hex,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const beam = new THREE.Mesh(beamGeo, beamMat);
  root.add(beam);

  // Ground ring
  const ringGeo = reg.geo(new THREE.RingGeometry(1.15, 1.65, 28));
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = reg.mat(
    new THREE.MeshBasicMaterial({
      color: talkRing.inner.hex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const groundRing = new THREE.Mesh(ringGeo, ringMat);
  groundRing.position.y = 0.08;
  root.add(groundRing);

  // Floating rotating 3D torus ring around the badge
  const torusGeo = reg.geo(new THREE.TorusGeometry(0.95, 0.055, 4, 24));
  const floatingRing = new THREE.Mesh(torusGeo, ringMat);
  floatingRing.position.y = 3.2;
  root.add(floatingRing);

  // Crisp numbered badge sprite
  const badgeTex = makeNumberBadgeTexture(reg, stepNumber, talkRing.inner.css, worldPalette.ink.css);
  const badgeMat = reg.mat(new THREE.SpriteMaterial({ map: badgeTex, depthTest: true }));
  const badge = new THREE.Sprite(badgeMat);
  badge.scale.set(1.55, 1.55, 1);
  badge.position.y = 3.2;
  root.add(badge);

  return { root, beam, groundRing, floatingRing, badge, beamMat, ringMat, badgeMat, badgeOpacity: 1, stepNumber };
}

/** Updates a station marker's appearance based on whether it is done, active next, later, or unreachable. */
export function styleStationMarker(
  marker: StationMarkerRig,
  state: 'done' | 'next' | 'later' | 'unreachable',
  result: JourneyStepResult | undefined,
  reg: ResourceRegistry,
): void {
  if (state === 'next') {
    marker.beam.visible = true;
    marker.floatingRing.visible = true;
    marker.beamMat.color.setHex(talkRing.inner.hex);
    marker.beamMat.opacity = 0.30;
    marker.ringMat.color.setHex(talkRing.inner.hex);
    marker.ringMat.opacity = 0.95;
    marker.badgeMat.map = makeNumberBadgeTexture(reg, marker.stepNumber, talkRing.inner.css, worldPalette.ink.css);
    marker.badgeOpacity = 1;
    marker.badge.scale.set(1.65, 1.65, 1);
  } else if (state === 'done') {
    const color = result === 'blocked'
      ? statusPalette.blocked
      : result === 'unclear'
        ? statusPalette.unclear
        : statusPalette.helped;
    const textCss = result === 'unclear' ? worldPalette.ink.css : worldPalette.white.css;
    marker.beam.visible = false;
    marker.floatingRing.visible = false;
    marker.ringMat.color.setHex(color.hex);
    marker.ringMat.opacity = 0.78;
    marker.badgeMat.map = makeNumberBadgeTexture(reg, marker.stepNumber, color.css, textCss);
    marker.badgeOpacity = 0.9;
    marker.badge.scale.set(1.2, 1.2, 1);
  } else {
    const alpha = state === 'unreachable' ? 0.32 : 0.65;
    marker.beam.visible = false;
    marker.floatingRing.visible = false;
    marker.ringMat.color.setHex(worldPalette.kerb.hex);
    marker.ringMat.opacity = alpha;
    marker.badgeMat.map = makeNumberBadgeTexture(reg, marker.stepNumber, '#FFFFFF', worldPalette.ink.css);
    marker.badgeOpacity = alpha;
    marker.badge.scale.set(1.15, 1.15, 1);
  }
  marker.badgeMat.opacity = marker.badgeOpacity;
}
