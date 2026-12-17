import * as THREE from 'three';
import { worldPalette as colours } from '../ui/palette';
import type { ResourceRegistry } from './worldBuilders';
import type { ColliderBox, Vec2 } from './physics';

/** Frame the civic walk with calm Malaysian stone planters, warm civic pennants, palms, soft horizon hills and clouds. */
export function dressPlaza(scene: THREE.Scene, spawn: Vec2, reg: ResourceRegistry, boxes: ColliderBox[]): void {
  const plaza = new THREE.Group();
  plaza.position.set(spawn.x, 0, spawn.z);
  scene.add(plaza);
  const cube = reg.geo(new THREE.BoxGeometry());
  const leaves = reg.geo(new THREE.IcosahedronGeometry(1));
  const cloudPuff = reg.geo(new THREE.SphereGeometry(1, 10, 8));
  const flag = reg.geo(new THREE.ConeGeometry(0.46, 0.88, 3));
  const paints = new Map<number, THREE.MeshLambertMaterial>();
  function place(shape: THREE.BufferGeometry, colour: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const paint = paints.get(colour) ?? reg.mat(new THREE.MeshLambertMaterial({ color: colour }));
    paints.set(colour, paint);
    const mesh = new THREE.Mesh(shape, paint);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    plaza.add(mesh);
    if (shape === cube && y - h / 2 <= 0.1) {
      boxes.push({
        minX: spawn.x + x - w / 2, maxX: spawn.x + x + w / 2,
        minZ: spawn.z + z - d / 2, maxZ: spawn.z + z + d / 2,
      });
    }
    return mesh;
  }

  // Calm Malaysian civic pennants: warm limestone cream, sandstone, and restrained Signboard-blue accent
  // (saturated green / amber / red are reserved strictly for policy outcomes).
  const bunting = [0xf5efe4, 0xe6dac6, colours.civicRoof.hex, 0xf5efe4];
  const stoneBase = 0xd9d1c2;
  const stoneCoping = 0xefe9dd;
  const softLeaf = 0x5c8c59;
  const softLeafLight = 0x73a16a;
  const frangipaniCream = 0xf8f3e4;

  for (const side of [-1, 1]) {
    // Two strings on each side leave a clear view of the grand hall sign.
    for (const z of [-7, -17]) {
      for (let i = 0; i < 14; i++) {
        const x = 5.8 + i * 0.96;
        const y = 5.8 + 0.036 * (i - 6.5) ** 2;
        place(cube, colours.timberDark.hex, x * side, y, z, 1.04, 0.04, 0.04).rotation.z = side * (i - 6.5) * 0.072;
        place(flag, bunting[i % 4]!, x * side, y - 0.46, z, 1, 1, 0.12).rotation.z = Math.PI;
      }
      for (const x of [5.35, 18.7]) place(cube, 0x475569, side * x, 3.8, z, 0.11, 7.6, 0.11);
    }
    // Limestone civic boulevard planters with muted greenery and cream frangipani blossoms
    for (const z of [-6, -10, -14]) {
      place(cube, stoneBase, side * 7.8, 0.32, z, 1.5, 0.64, 3.6);
      place(cube, stoneCoping, side * 7.8, 0.64, z, 1.65, 0.15, 3.75);
      for (let i = 0; i < 5; i++) {
        const offset = z + i * 0.72 - 1.44;
        place(leaves, i % 2 ? softLeaf : softLeafLight, side * 7.8, 0.85, offset, 0.92, 0.54, 0.82);
        if (i % 2 === 0) {
          place(leaves, frangipaniCream, side * 7.35, 1.24, offset, 0.18, 0.16, 0.18);
        }
      }
    }
    // Tall, slim palms beside the front steps.
    for (const x of [12, 17]) {
      const height = x === 12 ? 7 : 9;
      place(cube, colours.trunk.hex, side * x, height / 2, -26, 0.38, height, 0.38);
      for (let i = 0; i < 9; i++) {
        const angle = i * Math.PI * 2 / 9;
        const leaf = place(leaves, i % 2 ? softLeaf : softLeafLight,
          side * x + Math.sin(angle) * 1.48, height, -26 + Math.cos(angle) * 1.48, 0.74, 0.23, 2.28);
        leaf.rotation.set(i % 2 ? -0.32 : 0.22, angle, 0, 'YXZ');
      }
    }
  }

  // Soft hazy horizon hills & high, smooth cloud bands (clean from both street level and elevated overview fly-over).
  const hillHaze = 0x8ea99a;
  const cloudTint = 0xf4f8fc;
  for (let i = 0; i < 13; i++) {
    const angle = (i * 2 * Math.PI) / 13;
    place(cloudPuff, hillHaze, 165 * Math.sin(angle), -16, 165 * Math.cos(angle), 68, 28 + (i % 3) * 7, 52);
    if (i % 2 === 0) {
      const cloudDist = 128 + (i % 3) * 14;
      const cloudY = 44 + (i % 3) * 5;
      for (let j = -1; j <= 1; j++) {
        place(
          cloudPuff,
          cloudTint,
          cloudDist * Math.sin(angle) + 8.5 * j,
          cloudY + (j === 0 ? 1.4 : 0),
          cloudDist * Math.cos(angle),
          j === 0 ? 13 : 9,
          j === 0 ? 3.6 : 2.5,
          j === 0 ? 8.5 : 6.5,
        );
      }
    }
  }
}
