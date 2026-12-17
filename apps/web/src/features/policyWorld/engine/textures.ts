import type * as PhaserType from 'phaser';
import { statusPalette, worldPalette as palette } from '../ui/palette';
import { HOUSE_STYLES, TILE, TILE_COUNT, TILES } from './layout';

// Every picture in the town, drawn in code once per game: tiles, houses, the aid office, trees, people and markers.
// All original simple shapes, seen from above. Faces right (angle 0), so a person or a marker turns with rotation.

export const NPC_STYLES = 6;
const ROOFS = [0xc0533a, 0x3f6fb5, 0x4f8a4b, 0x9a5fb0, 0xc58a2b, 0x3a8f8f];
const SHIRTS = [0xe07a5f, 0x3d85c6, 0x81b29a, 0xf2cc8f, 0x9c6ade, 0x5fb3b3];
const SKINS = [0x8d5524, 0xc68642, 0xe0ac69, 0xf1c27d, 0xa86b3c, 0xd9a066];
const HAIR = [0x2b1d0e, 0x1b1b1b, 0x4a3426, 0x3b2a1a, 0x222222, 0x5a3e2b];

/** Draws every texture the scene uses into the scene's texture manager. Safe to call twice. */
export function makeTextures(scene: PhaserType.Scene): void {
  if (scene.textures.exists('tiles')) return;
  drawTiles(scene);
  const g = scene.make.graphics({ x: 0, y: 0 }, false);

  for (let style = 0; style < HOUSE_STYLES; style += 1) {
    g.clear();
    drawHouse(g, ROOFS[style] ?? 0xc0533a);
    g.generateTexture(`house-${style}`, 2 * TILE, 2 * TILE);
  }

  g.clear();
  drawAidOffice(g);
  g.generateTexture('aid-office', 8 * TILE, 5 * TILE);

  for (let variant = 0; variant < 2; variant += 1) {
    g.clear();
    g.fillStyle(0x000000, 0.18).fillCircle(22, 24, 18);
    g.fillStyle(variant === 0 ? 0x2f7d32 : 0x3b8f3e, 1).fillCircle(20, 20, 18);
    g.fillStyle(variant === 0 ? 0x43a047 : 0x5cb860, 1).fillCircle(15, 15, 9).fillCircle(26, 18, 7);
    g.generateTexture(`tree-${variant}`, 42, 42);
  }

  for (let style = 0; style < NPC_STYLES; style += 1) {
    g.clear();
    drawPerson(g, SHIRTS[style] ?? 0xe07a5f, SKINS[style] ?? 0xc68642, HAIR[style] ?? 0x222222, false);
    g.generateTexture(`npc-${style}`, 28, 28);
  }
  g.clear();
  drawPerson(g, palette.officerShirt.hex, 0xc68642, 0x1b1b1b, true);
  g.generateTexture('player', 28, 28);

  g.clear();
  for (let ring = 0; ring < 6; ring += 1) g.fillStyle(statusPalette.helped.hex, 0.12).fillCircle(24, 24, 24 - ring * 3);
  g.generateTexture('glow', 48, 48);

  g.clear();
  g.fillStyle(statusPalette.blocked.hex, 1).fillTriangle(10, 22, 1, 6, 19, 6).fillCircle(10, 7, 9);
  g.fillStyle(0xffffff, 1).fillRect(9, 2, 3, 7).fillRect(9, 11, 3, 2);
  g.generateTexture('alert', 20, 24);

  g.clear();
  g.lineStyle(4, 0xffffff, 1).strokeCircle(24, 24, 20);
  g.generateTexture('ring', 48, 48);

  g.clear();
  g.fillStyle(0x0b2545, 0.85).fillRoundedRect(0, 0, 28, 28, 6);
  g.lineStyle(2, 0xffffff, 1).strokeRoundedRect(1, 1, 26, 26, 6);
  g.generateTexture('keycap', 28, 28);
  g.destroy();
}

/** The tileset: one 32-pixel square per TILES index, left to right. */
function drawTiles(scene: PhaserType.Scene) {
  const canvas = scene.textures.createCanvas('tiles', TILE * TILE_COUNT, TILE);
  if (!canvas) return;
  const ctx = canvas.getContext();
  const square = (index: number, colour: string) => {
    ctx.fillStyle = colour;
    ctx.fillRect(index * TILE, 0, TILE, TILE);
  };
  const specks = (index: number, colour: string) => {
    ctx.fillStyle = colour;
    for (const [x, y] of [[5, 7], [20, 4], [12, 18], [26, 22], [7, 27], [17, 11]] as const) ctx.fillRect(index * TILE + x, y, 2, 2);
  };
  square(TILES.grass, palette.grass.css);
  specks(TILES.grass, palette.grassShade.css);
  square(TILES.road, palette.road.css);
  square(TILES.roadLineH, palette.road.css);
  ctx.fillStyle = palette.roadLine.css;
  ctx.fillRect(TILES.roadLineH * TILE + 4, 15, 14, 3);
  square(TILES.roadLineV, palette.road.css);
  ctx.fillRect(TILES.roadLineV * TILE + 15, 4, 3, 14);
  square(TILES.pavement, palette.pavement.css);
  ctx.strokeStyle = palette.kerb.css;
  ctx.strokeRect(TILES.pavement * TILE + 0.5, 0.5, TILE - 1, TILE - 1);
  square(TILES.parkGrass, palette.grass.css);
  specks(TILES.parkGrass, palette.grassShade.css);
  square(TILES.path, palette.laterite.css);
  square(TILES.water, palette.water.css);
  ctx.fillStyle = palette.waterDeep.css;
  ctx.fillRect(TILES.water * TILE + 6, 10, 10, 2);
  ctx.fillRect(TILES.water * TILE + 16, 22, 8, 2);
  square(TILES.plaza, palette.plaza.css);
  ctx.strokeStyle = palette.kerb.css;
  ctx.strokeRect(TILES.plaza * TILE + 0.5, 0.5, TILE / 2, TILE / 2);
  ctx.strokeRect(TILES.plaza * TILE + TILE / 2 + 0.5, TILE / 2 + 0.5, TILE / 2 - 1, TILE / 2 - 1);
  canvas.refresh();
}

/** A house from above: a two-tone gabled roof, a chimney and a door step on the bottom edge. */
function drawHouse(g: PhaserType.GameObjects.Graphics, roof: number) {
  const size = 2 * TILE;
  g.fillStyle(0x000000, 0.2).fillRect(4, 6, size - 4, size - 6);
  g.fillStyle(roof, 1).fillRect(2, 2, size - 6, size - 8);
  g.fillStyle(0x000000, 0.15).fillRect(2, (size - 6) / 2, size - 6, (size - 8) / 2 - 1);
  g.lineStyle(2, 0xffffff, 0.35).lineBetween(2, (size - 6) / 2, size - 4, (size - 6) / 2);
  g.fillStyle(0x6d4c41, 1).fillRect(size - 20, 8, 8, 8);
  g.fillStyle(0x8d6e63, 1).fillRect(size / 2 - 8, size - 8, 14, 6);
}

/** The aid office from above: a flat civic-blue roof with a heart emblem, roof units and an entrance canopy. */
function drawAidOffice(g: PhaserType.GameObjects.Graphics) {
  const w = 8 * TILE;
  const h = 5 * TILE;
  g.fillStyle(0x000000, 0.2).fillRect(6, 8, w - 6, h - 8);
  g.fillStyle(palette.civicRoof.hex, 1).fillRect(2, 2, w - 8, h - 14);
  g.lineStyle(3, 0xffffff, 0.5).strokeRect(8, 8, w - 20, h - 26);
  g.fillStyle(0x90a4ae, 1).fillRect(20, 18, 22, 16).fillRect(w - 50, 18, 22, 16);
  g.fillStyle(0xffffff, 1).fillCircle(w / 2 - 3, h / 2 - 6, 26);
  g.fillStyle(0xe53935, 1).fillCircle(w / 2 - 11, h / 2 - 12, 9).fillCircle(w / 2 + 5, h / 2 - 12, 9);
  g.fillTriangle(w / 2 - 20, h / 2 - 9, w / 2 + 14, h / 2 - 9, w / 2 - 3, h / 2 + 10);
  g.fillStyle(palette.officerLanyard.hex, 1).fillRect(w / 2 - 30, h - 14, 54, 12);
}

/** A person from above, facing right: shadow, shoulders in their shirt colour, arms, head and hair. */
function drawPerson(g: PhaserType.GameObjects.Graphics, shirt: number, skin: number, hair: number, isPlayer: boolean) {
  g.fillStyle(0x000000, 0.22).fillEllipse(15, 16, 22, 20);
  if (isPlayer) g.lineStyle(3, 0xffffff, 1).strokeEllipse(14, 14, 24, 24);
  g.fillStyle(shirt, 1).fillEllipse(13, 14, 12, 22);
  g.fillStyle(skin, 1).fillCircle(17, 5, 3).fillCircle(17, 23, 3);
  g.fillStyle(skin, 1).fillCircle(14, 14, 6.5);
  g.fillStyle(hair, 1).fillCircle(12, 14, 5.5);
}
