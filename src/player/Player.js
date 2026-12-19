import * as THREE from 'three';
import { CONFIG } from '../core/config.js';

// First-person controller: WASD + mouse look + run, circle collision against the
// World's AABB colliders, head bob and footsteps.
export class Player {
  constructor(engine, world, bus) {
    this.engine = engine;
    this.camera = engine.camera;
    this.world = world;
    this.bus = bus;
    this.pos = new THREE.Vector3(0, 0, 2.4); // feet position on the floor
    this.yaw = 0;
    this.pitch = 0;
    this.vx = 0;
    this.vz = 0;
    this.bob = 0;
    this.stepDist = 0;
    this.sensitivity = 1.0;
    this.moving = false;
    this.running = false;
    this._tmp = { x: 0, z: 0 };
  }

  reset(x = 0, z = 2.4, yaw = 0, pitch = 0) {
    this.pos.set(x, 0, z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.vx = 0;
    this.vz = 0;
    this.bob = 0;
    this.stepDist = 0;
    this.syncCamera();
  }

  eyePosition(target = new THREE.Vector3()) {
    return target.set(this.pos.x, CONFIG.PLAYER_EYE, this.pos.z);
  }

  setLook(yaw, pitch) {
    this.yaw = yaw;
    this.pitch = Math.max(-1.45, Math.min(1.45, pitch));
    this.syncCamera();
  }

  syncCamera() {
    const cam = this.camera;
    const bobY = this.moving ? Math.sin(this.bob * 2) * 0.035 : 0;
    const bobX = this.moving ? Math.cos(this.bob) * 0.018 : 0;
    cam.position.set(this.pos.x + bobX * 0.3, CONFIG.PLAYER_EYE + bobY, this.pos.z);
    cam.rotation.set(this.pitch, this.yaw, 0);
  }

  update(dt, input) {
    // Mouse look
    const { dx, dy } = input.consumeMouse();
    if (dx !== 0 || dy !== 0) {
      const s = 0.0022 * this.sensitivity;
      this.yaw -= dx * s;
      this.pitch -= dy * s;
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
    }

    // Movement input as actions
    const fwd = (input.isDown('forward') ? 1 : 0) - (input.isDown('back') ? 1 : 0);
    const strafe = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0);
    this.running = input.isDown('run') && fwd > 0;
    const speed = this.running ? CONFIG.RUN_SPEED : CONFIG.WALK_SPEED;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    // forward = (-sin, -cos), right = (cos, -sin)
    let dirX = -sinY * fwd + cosY * strafe;
    let dirZ = -cosY * fwd - sinY * strafe;
    const len = Math.hypot(dirX, dirZ);
    if (len > 0.0001) {
      dirX /= len;
      dirZ /= len;
    }
    const targetVX = dirX * speed;
    const targetVZ = dirZ * speed;
    const accel = len > 0 ? 14 : 18;
    const k = Math.min(1, accel * dt);
    this.vx += (targetVX - this.vx) * k;
    this.vz += (targetVZ - this.vz) * k;
    if (Math.abs(this.vx) < 0.01) this.vx = 0;
    if (Math.abs(this.vz) < 0.01) this.vz = 0;

    const beforeX = this.pos.x;
    const beforeZ = this.pos.z;
    const next = this._tmp;
    next.x = this.pos.x + this.vx * dt;
    next.z = this.pos.z + this.vz * dt;
    this.world.colliders.resolve(next, CONFIG.PLAYER_RADIUS);
    this.pos.x = next.x;
    this.pos.z = next.z;
    // Kill velocity into walls so we don't stick
    if (Math.abs(this.pos.x - (beforeX + this.vx * dt)) > 0.0005) this.vx *= 0.2;
    if (Math.abs(this.pos.z - (beforeZ + this.vz * dt)) > 0.0005) this.vz *= 0.2;

    const moved = Math.hypot(this.pos.x - beforeX, this.pos.z - beforeZ);
    this.moving = moved > 0.002;
    if (this.moving) {
      const rate = this.running ? 11 : 8.5;
      this.bob += dt * rate;
      this.stepDist += moved;
      const stride = this.running ? 2.0 : 1.55;
      if (this.stepDist >= stride) {
        this.stepDist = 0;
        this.bus?.emit('footstep', { running: this.running });
      }
    } else {
      this.bob = 0;
    }
    this.syncCamera();
  }
}
