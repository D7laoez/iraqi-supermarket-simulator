import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../core/config.js';

export const SHELF_ROW_H = 0.44;
export const SHELF_BASE_Y = 0.16;

// One physical shelf / fridge unit. Owns its slot state:
// slots[i] = null | { pid, count }
// Frame boxes are merged per material (3 meshes) so a shelf costs ~5 draw calls.
export class Shelf {
  constructor(world, def) {
    this.world = world;
    this.def = def;
    this.id = def.id;
    this.category = def.category || 'any';
    this.isFridge = !!def.isFridge;
    this.rows = def.rows ?? 4;
    this.cols = def.cols ?? 3;
    this.sides = def.sides ?? [0, 1];
    this.length = def.length;
    this.depth = def.depth ?? 0.9;
    this.height = def.height ?? 1.9;
    this.colW = this.length / this.cols;
    this.slotCount = this.sides.length * this.rows * this.cols;
    this.slots = new Array(this.slotCount).fill(null);
    this.group = new THREE.Group();
    this.group.position.set(def.x, 0, def.z);
    this.group.rotation.y = def.rotY ?? 0;
    this.group.name = `shelf:${this.id}`;
    this.geometries = [];
    this.build();
    this.group.updateMatrixWorld(true);
  }

  build() {
    const world = this.world;
    const { depth, height, length, rows } = this;
    const bodyKey = this.isFridge ? 'fridgeBody' : 'shelfMetal';
    const boardKey = this.isFridge ? 'fridgeShelf' : 'shelfBoard';
    const buckets = new Map();
    const addBox = (key, w, h, d, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(g);
    };

    // plinth, back panel, sides, top cap
    addBox('darkMetal', depth, SHELF_BASE_Y, length, 0, SHELF_BASE_Y / 2, 0);
    addBox(bodyKey, 0.05, height - SHELF_BASE_Y, length, 0, SHELF_BASE_Y + (height - SHELF_BASE_Y) / 2, 0);
    addBox(bodyKey, depth, height, 0.05, 0, height / 2, length / 2 - 0.025);
    addBox(bodyKey, depth, height, 0.05, 0, height / 2, -length / 2 + 0.025);
    addBox(bodyKey, depth, 0.06, length, 0, height + 0.03, 0);
    // shelf boards
    for (let r = 0; r < rows; r++) {
      addBox(boardKey, depth - 0.06, 0.03, length - 0.06, 0, SHELF_BASE_Y + r * SHELF_ROW_H - 0.015, 0);
    }

    if (this.isFridge) {
      const side = this.sides[0];
      const sign = side === 0 ? 1 : -1;
      const gx = sign * (depth / 2 - 0.015);
      // glass door frame + handle
      addBox('darkMetal', 0.045, height - 0.3, 0.07, gx, height / 2, length / 2 - 0.1);
      addBox('darkMetal', 0.045, height - 0.3, 0.07, gx, height / 2, -length / 2 + 0.1);
      addBox('darkMetal', 0.045, 0.07, length - 0.14, gx, height - 0.16, 0);
      addBox('darkMetal', 0.045, 0.07, length - 0.14, gx, 0.17, 0);
      addBox('darkMetal', 0.05, 0.9, 0.05, sign * (depth / 2 + 0.03), 1.2, length / 2 - 0.26);
      addBox('darkMetal', 0.04, 0.04, 0.08, sign * (depth / 2 + 0.005), 1.6, length / 2 - 0.26);
      addBox('darkMetal', 0.04, 0.04, 0.08, sign * (depth / 2 + 0.005), 0.8, length / 2 - 0.26);
      // glass pane
      const gg = new THREE.BoxGeometry(0.02, height - 0.3, length - 0.16);
      this.geometries.push(gg);
      const glass = new THREE.Mesh(gg, world.mats.glass);
      glass.position.set(sign * (depth / 2 - 0.01), height / 2, 0);
      this.group.add(glass);
      // header sign (both faces)
      const signMat = world.signMaterial(`fridge:${this.id}`, '❄ المشروبات الباردة', { w: 256, h: 64, bg: '#0b4f6c', fg: '#e8f7ff', size: 28 });
      const sg = new THREE.PlaneGeometry(length - 0.1, 0.26);
      this.geometries.push(sg);
      for (const dir of [1, -1]) {
        const p = new THREE.Mesh(sg, signMat);
        p.position.set(dir * 0.02, height + 0.2, 0);
        p.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        this.group.add(p);
      }
    } else {
      const label = CONFIG.CATEGORY_NAMES[this.category] || 'عام';
      addBox('darkMetal', 0.04, 0.34, Math.min(length * 0.54, 1.6), 0, height + 0.24, 0);
      const signMat = world.signMaterial(`shelfcat:${this.category}`, label, { w: 256, h: 64, bg: '#173a2b', fg: '#f4e9c8', size: 30 });
      const sg = new THREE.PlaneGeometry(Math.min(length * 0.5, 1.5), 0.3);
      this.geometries.push(sg);
      for (const side of this.sides) {
        const dir = side === 0 ? 1 : -1;
        const p = new THREE.Mesh(sg, signMat);
        p.position.set(dir * 0.03, height + 0.24, 0);
        p.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        this.group.add(p);
      }
    }

    // merge frame buckets into one mesh per material
    for (const [key, geos] of buckets) {
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      this.geometries.push(merged);
      const mesh = new THREE.Mesh(merged, world.mats[key]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }

    // invisible hit box used for raycast interaction
    const hg = new THREE.BoxGeometry(depth + 0.16, height + 0.1, length + 0.06);
    this.geometries.push(hg);
    this.hitMesh = new THREE.Mesh(hg, world.mats.hit);
    this.hitMesh.position.set(0, (height + 0.1) / 2, 0);
    this.hitMesh.userData.shelf = this;
    this.group.add(this.hitMesh);
  }

  boardTopY(row) {
    return SHELF_BASE_Y + row * SHELF_ROW_H;
  }

  slotIndex(sideIdx, row, col) {
    return sideIdx * this.rows * this.cols + row * this.cols + col;
  }

  slotInfo(idx) {
    const perSide = this.rows * this.cols;
    const sideIdx = Math.floor(idx / perSide);
    const rest = idx % perSide;
    const row = Math.floor(rest / this.cols);
    const col = rest % this.cols;
    const side = this.sides[sideIdx] ?? 0;
    const sign = side === 0 ? 1 : -1;
    return { sideIdx, side, sign, row, col };
  }

  localUnitPos(idx, unit, unitsInSlot) {
    const { sign, row, col } = this.slotInfo(idx);
    const x = sign * (this.depth / 2 - 0.17);
    const y = this.boardTopY(row) + 0.004;
    const spread = Math.min(this.colW * 0.5, 0.6);
    const perRow = 2;
    const colInSlot = unit % perRow;
    const rowInSlot = Math.floor(unit / perRow);
    const zBase = -this.length / 2 + (col + 0.5) * this.colW;
    const z = zBase + (colInSlot - (perRow - 1) / 2) * Math.min(0.19, spread);
    const xBack = rowInSlot > 0 ? -sign * 0.13 : 0;
    void unitsInSlot;
    return { x: x + xBack, y, z, rotY: 0 };
  }

  localSlotCenter(idx) {
    const { sign, row, col } = this.slotInfo(idx);
    return {
      x: sign * (this.depth / 2 + 0.05),
      y: this.boardTopY(row) + 0.14,
      z: -this.length / 2 + (col + 0.5) * this.colW
    };
  }

  slotWorldPos(idx, target = new THREE.Vector3()) {
    const l = this.localSlotCenter(idx);
    const c = Math.cos(this.group.rotation.y);
    const s = Math.sin(this.group.rotation.y);
    return target.set(
      this.group.position.x + l.x * c + l.z * s,
      l.y,
      this.group.position.z - l.x * s + l.z * c
    );
  }

  fromWorldHit(point) {
    const local = this.group.worldToLocal(point.clone());
    const side = local.x >= 0 ? 0 : 1;
    let sideIdx = this.sides.indexOf(side);
    if (sideIdx < 0) sideIdx = 0;
    const row = Math.max(0, Math.min(this.rows - 1, Math.floor((local.y - 0.04) / SHELF_ROW_H)));
    const col = Math.max(0, Math.min(this.cols - 1, Math.floor((local.z + this.length / 2) / this.colW)));
    return this.slotIndex(sideIdx, row, col);
  }

  worldAABB() {
    const rot = Math.abs(Math.sin(this.group.rotation.y)) > 0.5;
    const halfX = rot ? this.length / 2 : this.depth / 2;
    const halfZ = rot ? this.depth / 2 : this.length / 2;
    return {
      minX: this.def.x - halfX,
      maxX: this.def.x + halfX,
      minZ: this.def.z - halfZ,
      maxZ: this.def.z + halfZ
    };
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    this.geometries = [];
  }
}
