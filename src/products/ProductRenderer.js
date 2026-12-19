import * as THREE from 'three';
import { labelTexture } from '../world/textures.js';
import { PRODUCT_MAP } from '../data/products.js';
import { shapeGeometry } from './productVisuals.js';

// Instanced rendering of every product unit visible on shelves.
// One InstancedMesh per product id keeps draw calls at <= number of stocked products.
const CAPACITY = 128;

export class ProductRenderer {
  constructor(scene) {
    this.scene = scene;
    this.materials = new Map();
    this.meshes = new Map();
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._e = new THREE.Euler();
    this.totalInstances = 0;
  }

  getMaterial(pid) {
    if (!this.materials.has(pid)) {
      const mat = new THREE.MeshStandardMaterial({
        map: labelTexture(pid),
        roughness: 0.62,
        metalness: 0.04
      });
      this.materials.set(pid, mat);
    }
    return this.materials.get(pid);
  }

  createSingleMesh(pid) {
    const p = PRODUCT_MAP[pid];
    const geo = shapeGeometry(p.shape);
    const mesh = new THREE.Mesh(geo, this.getMaterial(pid));
    const s = p.size || 1;
    mesh.scale.setScalar(s);
    return mesh;
  }

  _getMesh(pid) {
    let mesh = this.meshes.get(pid);
    if (!mesh) {
      const p = PRODUCT_MAP[pid];
      mesh = new THREE.InstancedMesh(shapeGeometry(p.shape), this.getMaterial(pid), CAPACITY);
      mesh.name = `products:${pid}`;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(mesh);
      this.meshes.set(pid, mesh);
    }
    return mesh;
  }

  // byPid: Map<pid, Array<{x,y,z,rotY,scale}>>
  sync(byPid) {
    let total = 0;
    for (const [pid, items] of byPid) {
      const mesh = this._getMesh(pid);
      const n = Math.min(items.length, CAPACITY);
      for (let i = 0; i < n; i++) {
        const it = items[i];
        this._p.set(it.x, it.y, it.z);
        this._e.set(0, it.rotY || 0, 0);
        this._q.setFromEuler(this._e);
        this._s.setScalar(it.scale || 1);
        this._m.compose(this._p, this._q, this._s);
        mesh.setMatrixAt(i, this._m);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      total += n;
    }
    // Hide products that are no longer present
    for (const [pid, mesh] of this.meshes) {
      if (!byPid.has(pid)) mesh.count = 0;
    }
    this.totalInstances = total;
  }

  dispose() {
    for (const mesh of this.meshes.values()) {
      this.scene.remove(mesh);
      mesh.dispose();
    }
    this.meshes.clear();
    for (const mat of this.materials.values()) mat.dispose();
    this.materials.clear();
  }
}
