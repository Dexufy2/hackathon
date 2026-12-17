import * as THREE from 'three';
import { worldPalette as colours } from '../ui/palette';
import type { ResourceRegistry } from './worldBuilders';
import type { ColliderBox, Vec2 } from './physics';

/** Frame the walk with planted beds, festive pennants and distant green hills. */
export function dressPlaza(scene: THREE.Scene, spawn: Vec2, reg: ResourceRegistry, boxes: ColliderBox[]): void {
  const plaza = new THREE.Group();
  plaza.position.set(spawn.x, 0, spawn.z);
  scene.add(plaza);
  const cube = reg.geo(new THREE.BoxGeometry());
  const leaves = reg.geo(new THREE.IcosahedronGeometry(1));
  const flag = reg.geo(new THREE.ConeGeometry(0.54, 1.05, 3));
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

  const bunting = [colours.civicRoof, colours.officerLanyard, colours.hibiscus, colours.frangipani];
  for (const side of [-1, 1]) {
    // Two strings on each side leave a clear view of the office sign.
    for (const z of [-7, -17]) {
      for (let i = 0; i < 14; i++) {
        const x = 5.8 + i * 0.96;
        const y = 5.8 + 0.036 * (i - 6.5) ** 2;
        place(cube, colours.timberDark.hex, x * side, y, z, 1.04, 0.04, 0.04).rotation.z = side * (i - 6.5) * 0.072;
        place(flag, bunting[i % 4]!.hex, x * side, y - 0.52, z, 1, 1, 0.14).rotation.z = Math.PI;
      }
      for (const x of [5.35, 18.7]) place(cube, colours.timberDark.hex, side * x, 3.8, z, 0.11, 7.6, 0.11);
    }
    for (const z of [-6, -10, -14]) {
      place(cube, colours.roofClay.hex, side * 7.8, 0.32, z, 1.5, 0.64, 3.6);
      place(cube, colours.shopCream.hex, side * 7.8, 0.64, z, 1.65, 0.15, 3.75);
      for (let i = 0; i < 5; i++) {
        const offset = z + i * 0.72 - 1.44;
        place(leaves, i % 2 ? colours.canopy.hex : colours.canopyLight.hex, side * 7.8, 0.85, offset, 0.92, 0.54, 0.82);
        place(leaves, i % 2 ? colours.hibiscus.hex : colours.frangipani.hex, side * 7.35, 1.27, offset, 0.22, 0.2, 0.22);
      }
    }
    // Tall, slim palms beside the front steps.
    for (const x of [12, 17]) {
      const height = x === 12 ? 7 : 9;
      place(cube, colours.trunk.hex, side * x, height / 2, -26, 0.38, height, 0.38);
      for (let i = 0; i < 9; i++) {
        const angle = i * Math.PI * 2 / 9;
        const leaf = place(leaves, i % 2 ? colours.palmFrond.hex : colours.canopyLight.hex,
          side * x + Math.sin(angle) * 1.48, height, -26 + Math.cos(angle) * 1.48, 0.74, 0.23, 2.28);
        leaf.rotation.set(i % 2 ? -0.32 : 0.22, angle, 0, 'YXZ');
      }
    }
  }
  for (let i = 0; i < 13; i++) {
    const angle = (i * 2 * Math.PI) / 13;
    place(leaves, colours.shutter.hex, 155 * Math.sin(angle), -14, 155 * Math.cos(angle), 64, 29 + (i % 3) * 8, 48);
    for (let j = -1; j <= 1; j++) {
      place(leaves, colours.white.hex, 85 * Math.sin(angle) + 7 * j, 16 + (i % 4) * 3, 85 * Math.cos(angle), 9, j === 0 ? 4 : 2, 6);
    }
  }
}
