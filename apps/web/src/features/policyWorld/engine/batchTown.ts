import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ResourceRegistry } from './worldBuilders';

function isDynamicNode(node: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = node;
  while (cur) {
    if (cur.userData?.dynamic === true) return true;
    cur = cur.parent;
  }
  return false;
}

/** Bake opaque scenery into local groups so a street behind the camera can be skipped entirely. */
export function batchTown(scene: THREE.Scene, reg: ResourceRegistry): void {
  const cells = new Map<string, THREE.BufferGeometry[]>();
  const baked: THREE.Mesh[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || !(node.material instanceof THREE.MeshLambertMaterial)) return;
    if (node.material.map || node.material.transparent) return;
    if (isDynamicNode(node)) return;
    const { x, z } = new THREE.Vector3().setFromMatrixPosition(node.matrixWorld);
    const key = `${Math.floor(x / 36)}:${Math.floor(z / 36)}`;
    const geometry: THREE.BufferGeometry = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
    geometry.applyMatrix4(node.matrixWorld);
    geometry.deleteAttribute('uv');
    const count = geometry.getAttribute('position').count;
    const colours = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    const { r, g, b } = node.material.color;
    for (let i = 0; i < count; i++) colours.setXYZ(i, r, g, b);
    geometry.setAttribute('color', colours);
    const group = cells.get(key) ?? [];
    group.push(geometry);
    cells.set(key, group);
    baked.push(node);
  });

  const paint = reg.mat(new THREE.MeshLambertMaterial({ vertexColors: true }));
  for (const node of baked) node.removeFromParent();
  for (const parts of cells.values()) {
    const geometry = reg.geo(mergeGeometries(parts));
    scene.add(new THREE.Mesh(geometry, paint));
    for (const part of parts) part.dispose();
  }
}

/** How far a dimmed resident's colours fall toward a flat grey: people a policy switch newly blocks lose their colour. */
const DIM_TO_GREY = 0.6;
const DIM_GREY = new THREE.Color(0x8a9099);
const dimColour = new THREE.Color();

/**
 * Keep the animated skeletons, but draw matching body parts for all nearby residents in one pass. The returned sync
 * draws the residents in `dimmed` greyed out.
 */
export function batchResidents(scene: THREE.Scene, roots: THREE.Group[], reg: ResourceRegistry): (dimmed?: ReadonlySet<THREE.Object3D>) => void {
  const parts = new Map<THREE.BufferGeometry, { root: THREE.Group; mesh: THREE.Mesh }[]>();
  for (const root of roots) {
    root.traverse((mesh) => {
      if (!(mesh instanceof THREE.Mesh) || !(mesh.material instanceof THREE.MeshLambertMaterial)) return;
      const group = parts.get(mesh.geometry) ?? [];
      group.push({ root, mesh });
      parts.set(mesh.geometry, group);
      mesh.layers.disableAll();
    });
  }
  const paint = reg.mat(new THREE.MeshLambertMaterial());
  const batches = Array.from(parts, ([geometry, group]) => {
    const batch = reg.instances(new THREE.InstancedMesh(geometry, paint, group.length));
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batch.frustumCulled = false;
    scene.add(batch);
    return { batch, group };
  });

  return (dimmed) => {
    for (const root of roots) {
      if (root.visible) root.updateMatrixWorld(true);
    }
    for (const { batch, group } of batches) {
      let count = 0;
      for (const { root, mesh } of group) {
        if (!root.visible || !mesh.visible || !(mesh.material instanceof THREE.MeshLambertMaterial)) continue;
        batch.setMatrixAt(count, mesh.matrixWorld);
        batch.setColorAt(count, dimmed?.has(root) ? dimColour.copy(mesh.material.color).lerp(DIM_GREY, DIM_TO_GREY) : mesh.material.color);
        count++;
      }
      batch.count = count;
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    }
  };
}
