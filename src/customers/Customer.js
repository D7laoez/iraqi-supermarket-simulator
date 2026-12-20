import * as THREE from 'three';
import { createAvatar, animateAvatar, attachBasket, attachCart } from './avatar.js';

// One shopper: path-following FSM + animated low-poly avatar (shared geometry).
// States: toShelf | browse | toQueue | queue | leave  (set by goToNode / _onArrive)
export class Customer {
  constructor(manager, cfg) {
    this.manager = manager;
    this.id = cfg.id;
    this.name = cfg.name;
    this.type = cfg.type || 'normal';
    this.budget = cfg.budget;
    this.remainingBudget = cfg.budget;
    this.list = cfg.list; // [{pid}]
    this.cart = []; // [{pid, price}]
    this.state = 'enter';
    this.pos = new THREE.Vector3(0, 0, 2.6);
    this.heading = Math.PI;
    this.path = [];
    this.pathIdx = 0;
    this.targetNode = null;
    this.nextState = 'leave';
    this.arrived = false;
    this.arriveHandled = false;
    this.speed = (cfg.speed ?? 1.15) + Math.random() * 0.25;
    this.queueIndex = -1;
    this.queueNode = null;
    this.waitTime = 0;
    this.patience = 55 * (cfg.patienceMul ?? 1);
    this.current = null;
    this.browseTimer = 0;
    this.moving = false;
    this.doorWait = 0;
    this.facing = null;
    this.visual = this._buildVisual(cfg);
    manager.world.scene.add(this.visual);
    this._syncVisual(0);
  }

  _buildVisual(cfg) {
    const av = createAvatar(cfg.look);
    if (cfg.hasCart) attachCart(av);
    else attachBasket(av);
    this.avatar = av;
    return av.group;
  }

  _syncVisual(dt) {
    this.visual.position.set(this.pos.x, 0, this.pos.z);
    if (this.facing !== null) this.heading = this.facing;
    this.visual.rotation.y = this.heading;
    animateAvatar(this.avatar, dt, this.moving, this.speed);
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
    try {
      this.avatar?.mixer?.stopAllAction();
    } catch {
      /* ignore */
    }
    this.manager.world.scene.remove(this.visual);
  }
}
