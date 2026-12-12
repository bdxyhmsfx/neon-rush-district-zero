import * as THREE from 'three';
import packUrl from '../../art_pipeline/campus_assets/models/campus_assets.glb?inline';
import manifest from '../../art_pipeline/campus_assets/asset_manifest.json';
import { disposeEmbeddedGlb, loadEmbeddedGlb } from './EmbeddedGlb.js';

export const CAMPUS_ASSETS = Object.fromEntries(manifest.assets.map((asset) => [asset.node, asset]));

export function assetFootprint({ name, x, z, yaw, scale }) {
  const { min_xz: min, max_xz: max } = CAMPUS_ASSETS[name].footprint;
  const dx = (min[0] + max[0]) * scale / 2;
  const dz = (min[1] + max[1]) * scale / 2;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: x + c * dx - s * dz, z: z + s * dx + c * dz, yaw,
    width: (max[0] - min[0]) * scale, depth: (max[1] - min[1]) * scale };
}

export class CampusAssetLibrary {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'Campus paper asset instances';
    this.materials = new Map();
    this.model = null;
    this.disposed = false;
    this.ready = loadEmbeddedGlb(packUrl).then((scene) => {
      if (this.disposed) {
        disposeEmbeddedGlb(scene);
        return false;
      }
      this.model = scene;
      scene.updateMatrixWorld(true);
      return true;
    }).catch((error) => {
      if (!this.disposed) console.warn('屏峰环线公共资产加载失败', error);
      return false;
    });
  }

  material(source) {
    if (!this.materials.has(source)) {
      if (source.map) source.map.anisotropy = 8;
      this.materials.set(source, new THREE.MeshLambertMaterial({
        color: source.color, map: source.map, side: source.side,
      }));
    }
    return this.materials.get(source);
  }

  addTo(parent, entries) {
    const batches = new Map();
    const transform = new THREE.Object3D();
    for (const { name, x, y, z, yaw, scale, shadow, tile } of entries) {
      const node = this.model.getObjectByName(name);
      if (!node) throw new Error(`Campus asset is missing ${name}`);
      transform.position.set(x, y, z);
      transform.rotation.y = -yaw;
      transform.scale.setScalar(scale);
      transform.updateMatrix();
      node.traverse((mesh) => {
        if (!mesh.isMesh) return;
        const key = `${mesh.id}/${shadow}/${tile}`;
        if (!batches.has(key)) batches.set(key, { mesh, shadow, matrices: [] });
        batches.get(key).matrices.push(new THREE.Matrix4().multiplyMatrices(transform.matrix, mesh.matrixWorld));
      });
    }
    for (const { mesh, shadow, matrices } of batches.values()) {
      const { geometry, material } = mesh;
      const ink = Array.isArray(material) ? material.map((source) => this.material(source)) : this.material(material);
      const instanced = new THREE.InstancedMesh(geometry, ink, matrices.length);
      instanced.name = mesh.name;
      for (const [i, matrix] of matrices.entries()) instanced.setMatrixAt(i, matrix);
      instanced.instanceMatrix.needsUpdate = true;
      instanced.computeBoundingSphere();
      instanced.castShadow = shadow;
      instanced.receiveShadow = true;
      this.root.add(instanced);
    }
    parent.add(this.root);
    return batches.size;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    this.root.traverse((object) => { if (object.isInstancedMesh) object.dispose(); });
    this.root.clear();
    for (const material of this.materials.values()) material.dispose();
    this.materials.clear();
    if (this.model) disposeEmbeddedGlb(this.model);
    this.model = null;
  }
}
