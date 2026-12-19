import * as THREE from 'three';
import { CONFIG } from '../core/config.js';
import { PRODUCT_MAP } from '../data/products.js';

// What the player is carrying in their hands: one product id, up to CARRY_CAP units.
export class CarrySystem {
  constructor(bus, productRenderer, camera) {
    this.bus = bus;
    this.productRenderer = productRenderer;
    this.pid = null;
    this.count = 0;
    this.cap = CONFIG.CARRY_CAP;
    this.handGroup = new THREE.Group();
    this.handGroup.position.set(0.3, -0.3, -0.52);
    camera.add(this.handGroup);
    this.visual = null;
  }

  get isEmpty() {
    return this.count <= 0 || !this.pid;
  }

  get room() {
    return this.cap - this.count;
  }

  canTake(pid) {
    if (this.isEmpty) return true;
    return this.pid === pid;
  }

  add(pid, n) {
    if (n <= 0) return 0;
    if (!this.canTake(pid)) return 0;
    const take = Math.min(n, this.room);
    if (take <= 0) return 0;
    this.pid = pid;
    this.count += take;
    this.refreshVisual();
    this.bus?.emit('carry:changed');
    return take;
  }

  remove(n) {
    const removed = Math.min(n, this.count);
    this.count -= removed;
    if (this.count <= 0) {
      this.count = 0;
      this.pid = null;
    }
    this.refreshVisual();
    this.bus?.emit('carry:changed');
    return removed;
  }

  clear() {
    this.pid = null;
    this.count = 0;
    this.refreshVisual();
    this.bus?.emit('carry:changed');
  }

  refreshVisual() {
    if (this.visual) {
      this.handGroup.remove(this.visual);
      this.visual = null;
    }
    if (this.pid) {
      const mesh = this.productRenderer.createSingleMesh(this.pid);
      const p = PRODUCT_MAP[this.pid];
      mesh.scale.multiplyScalar(0.85);
      mesh.rotation.set(0.1, -0.5, 0);
      mesh.position.set(0, -0.06 * Math.min(this.count - 1, 4), 0);
      mesh.frustumCulled = false;
      void p;
      this.visual = mesh;
      this.handGroup.add(mesh);
    }
  }

  snapshot() {
    return { pid: this.pid, count: this.count };
  }

  restore(data) {
    if (data && data.pid && PRODUCT_MAP[data.pid] && data.count > 0) {
      this.pid = data.pid;
      this.count = Math.min(this.cap, data.count | 0);
    } else {
      this.pid = null;
      this.count = 0;
    }
    this.refreshVisual();
    this.bus?.emit('carry:changed');
  }
}
