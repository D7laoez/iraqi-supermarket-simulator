import * as THREE from 'three';
import { createAvatar, animateAvatar } from './avatar.js';

// Staff NPCs (visual life for the worker / cashier upgrades). They never touch
// gameplay state — the actual restocking and checkout stay in Game/Cashier logic.
export class StaffNpc {
  constructor(world, look, waypoints, opts = {}) {
    this.world = world;
    this.waypoints = waypoints;
    this.idx = 0;
    this.speed = opts.speed || 1.1;
    this.pauseAt = opts.pauseAt ?? 1.5;
    this.pauseTimer = 0;
    this.static = !!opts.static;
    this.yaw = opts.yaw || 0;
    this.avatar = createAvatar(look);
    this.group = new THREE.Group();
    this.group.add(this.avatar.group);
    this.pos = new THREE.Vector3(waypoints[0].x, 0, waypoints[0].z);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    this.group.visible = false;
    world.scene.add(this.group);
    this.moving = false;
  }

  setVisible(v) {
    this.group.visible = !!v;
  }

  update(dt) {
    if (!this.group.visible) return;
    if (this.static) {
      animateAvatar(this.avatar, dt, false, 0);
      return;
    }
    if (this.pauseTimer > 0) {
      this.pauseTimer -= dt;
      animateAvatar(this.avatar, dt, false, 0);
      return;
    }
    const target = this.waypoints[this.idx];
    const dx = target.x - this.pos.x;
    const dz = target.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    // Staff prop the backroom door open when walking through the doorway
    if (Math.abs(this.pos.z + 12) < 1.6 && !this.world.backDoorOpen) this.world.setBackDoor(true);
    const step = this.speed * dt;
    if (dist <= Math.max(step, 0.04)) {
      this.pos.x = target.x;
      this.pos.z = target.z;
      this.idx = (this.idx + 1) % this.waypoints.length;
      this.pauseTimer = this.pauseAt;
      this.moving = false;
    } else {
      this.pos.x += (dx / dist) * step;
      this.pos.z += (dz / dist) * step;
      this.group.rotation.y = Math.atan2(dx, dz);
      this.moving = true;
    }
    this.group.position.set(this.pos.x, 0, this.pos.z);
    animateAvatar(this.avatar, dt, this.moving, this.speed);
  }
}
