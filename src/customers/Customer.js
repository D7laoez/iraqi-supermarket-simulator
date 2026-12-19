import * as THREE from 'three';
import { PRODUCT_MAP } from '../data/products.js';

// Shared avatar geometry (created once, reused by all customers).
let GEO = null;
function geo() {
  if (!GEO) {
    GEO = {
      body: new THREE.CapsuleGeometry(0.2, 0.62, 4, 10),
      head: new THREE.SphereGeometry(0.125, 12, 10),
      hair: new THREE.SphereGeometry(0.132, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      basket: new THREE.BoxGeometry(0.24, 0.17, 0.18)
    };
  }
  return GEO;
}

const BODY_COLORS = [0x6d4c41, 0x37474f, 0x1c3b5a, 0x5b2a4a, 0x2e5339, 0x7a3b2e, 0x4a3f6b, 0x8a6d3b, 0x20414a, 0x5a1f1f];
const SKIN_COLORS = [0xd9a066, 0xc98a56, 0xb97845, 0xe0b089, 0xa86b3c];
const matCache = new Map();
function matFor(color) {
  if (!matCache.has(color)) matCache.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
  return matCache.get(color);
}

export class Customer {
  constructor(manager, cfg) {
    this.manager = manager;
    this.id = cfg.id;
    this.name = cfg.name;
    this.budget = cfg.budget;
    this.remainingBudget = cfg.budget;
    this.list = cfg.list; // [{pid}]
    this.cart = []; // [{pid, price}]
    this.state = 'enter';
    this.pos = new THREE.Vector3(0, 0, 2.6);
    this.heading = 0;
    this.path = [];
    this.pathIdx = 0;
    this.targetNode = null;
    this.nextState = 'leave';
    this.arrived = false;
    this.arriveHandled = false;
    this.speed = 1.15 + Math.random() * 0.3;
    this.queueIndex = -1;
    this.queueNode = null;
    this.waitTime = 0;
    this.patience = 55;
    this.current = null;
    this.browseTimer = 0;
    this.bob = Math.random() * 6;
    this.moving = false;
    this.doorWait = 0;
    this.facing = null; // optional yaw override while browsing
    this.visual = this._buildVisual(cfg);
    manager.world.scene.add(this.visual);
    this._syncVisual(0);
  }

  _buildVisual(cfg) {
    const g = new THREE.Group();
    const bodyColor = cfg.bodyColor ?? BODY_COLORS[Math.floor(Math.random() * BODY_COLORS.length)];
    const skin = SKIN_COLORS[Math.floor(Math.random() * SKIN_COLORS.length)];
    const body = new THREE.Mesh(geo().body, matFor(bodyColor));
    body.position.y = 0.72;
    body.castShadow = true;
    g.add(body);
    const head = new THREE.Mesh(geo().head, matFor(skin));
    head.position.y = 1.28;
    head.castShadow = true;
    g.add(head);
    const hair = new THREE.Mesh(geo().hair, matFor(0x1a1410));
    hair.position.y = 1.3;
    g.add(hair);
    const basket = new THREE.Mesh(geo().basket, matFor(0xd1a35a));
    basket.position.set(0.3, 0.72, 0.12);
    basket.castShadow = true;
    g.add(basket);
    return g;
  }

  _syncVisual(dt) {
    this.visual.position.set(this.pos.x, 0, this.pos.z);
    if (this.facing !== null) this.heading = this.facing;
    this.visual.rotation.y = this.heading;
    if (this.moving) {
      this.bob += dt * 9;
      const b = Math.abs(Math.sin(this.bob)) * 0.035;
      this.visual.position.y = b;
      this.visual.rotation.z = Math.sin(this.bob) * 0.03;
    } else {
      this.visual.position.y = 0;
      this.visual.rotation.z = 0;
    }
  }

  goToNode(nodeId, nextState) {
    const graph = this.manager.graph;
    this.targetNode = nodeId;
    this.nextState = nextState;
    this.state = nextState; // 'toShelf' | 'toQueue' | 'leave' until arrival resolves it
    this.facing = null;
    this.arriveHandled = false;
    this.arrived = false;
    const dest = graph.pos(nodeId);
    if (!dest) {
      this.arrived = true;
      return;
    }
    let path = graph.pathFromPos(this.pos.x, this.pos.z, nodeId);
    if (!path || !path.length) path = [nodeId];
    this.path = path;
    this.pathIdx = path.length > 1 ? 1 : 0;
    if (path.length <= 1) {
      this.pos.x = dest.x;
      this.pos.z = dest.z;
      this.arrived = true;
    }
  }

  faceTo(x, z) {
    this.facing = Math.atan2(x - this.pos.x, z - this.pos.z);
  }

  faceYaw(yaw) {
    this.facing = yaw;
  }

  update(dt) {
    this.moving = false;
    if (!this.arrived) {
      const graph = this.manager.graph;
      const nextId = this.path[this.pathIdx];
      const target = graph.pos(nextId);
      if (!target) {
        this.arrived = true;
      } else {
        const dx = target.x - this.pos.x;
        const dz = target.z - this.pos.z;
        const dist = Math.hypot(dx, dz);
        // Door gate: never cross the z=0 doorway line while the door is closed
        const crossingDoor = (this.pos.z > 0 && target.z <= 0.2) || (this.pos.z < 0 && target.z >= -0.2);
        if (crossingDoor && !this.manager.world.doorOpen) {
          this.doorWait += dt;
          this.faceTo(target.x, target.z);
          if (this.doorWait > 14) {
            if (this.pos.z > 0) {
              // Gave up waiting outside
              this.manager.remove(this);
              return;
            }
            this.doorWait = 0; // let people inside pass out
          } else {
            this._syncVisual(dt);
            return;
          }
        }
        const step = this.speed * dt;
        if (dist <= Math.max(step, 0.05)) {
          this.pos.x = target.x;
          this.pos.z = target.z;
          this.pathIdx++;
          if (this.pathIdx >= this.path.length) this.arrived = true;
        } else {
          this.pos.x += (dx / dist) * step;
          this.pos.z += (dz / dist) * step;
          this.heading = Math.atan2(dx, dz);
          this.moving = true;
        }
      }
    }
    if (this.arrived && !this.arriveHandled) {
      this.arriveHandled = true;
      this._onArrive();
      if (this._removed) return;
    }
    if (this.state === 'browse') {
      this.browseTimer -= dt;
      if (this.browseTimer <= 0) this._finishBrowse();
    } else if (this.state === 'queue' && this.queueIndex === 0) {
      this.waitTime += dt;
      if (this.waitTime > this.patience) this.manager.onPatienceOut(this);
    }
    this._syncVisual(dt);
  }

  _onArrive() {
    const state = this.nextState;
    if (state === 'toShelf') {
      this.state = 'browse';
      this.browseTimer = 1.0 + Math.random() * 1.3;
      if (this.current?.shelf) {
        const c = this.current.shelf.slotWorldPos(this.current.slotIdx, new THREE.Vector3());
        this.faceTo(c.x, c.z);
      }
    } else if (state === 'toQueue') {
      this.state = 'queue';
      this.faceYaw(Math.PI); // face the counter (-Z)
    } else if (state === 'leave') {
      this.state = 'leave';
      if (this.targetNode === 'E0') {
        this.manager.remove(this);
      }
    }
  }

  _finishBrowse() {
    const cur = this.current;
    this.current = null;
    if (cur) {
      const removed = this.manager.shelfManager.take(cur.shelf.id, cur.slotIdx, 1);
      if (removed > 0) {
        this.cart.push({ pid: cur.pid, price: cur.price });
        this.remainingBudget -= cur.price;
        this.manager.world.refreshProducts();
        this.manager.bus.emit('customer:pickup', { pid: cur.pid, by: this.name });
      }
    }
    this.manager.pickNext(this);
  }

  dispose() {
    this._removed = true;
    this.manager.world.scene.remove(this.visual);
  }
}
