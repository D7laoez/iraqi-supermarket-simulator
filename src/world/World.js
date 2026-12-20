import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG, QUALITY_PRESETS } from '../core/config.js';
import { PRODUCTS, PRODUCT_MAP } from '../data/products.js';
import { Colliders } from './colliders.js';
import {
  floorTexture, backroomFloorTexture, wallTexture, brickTexture, asphaltTexture,
  sidewalkTexture, textTexture, posterTexture, shutterTexture, awningTexture,
  openSignTexture, speedSignTexture, binAtlas, binCellUV
} from './textures.js';
import { ShelfManager } from '../inventory/ShelfManager.js';
import { mergeColored, B, C, carMaterial, propMaterial } from './geoUtil.js';
import { ModelLibrary } from './ModelLibrary.js';

const STORE = { minX: -9, maxX: 9, minZ: -12, maxZ: 0, h: 3.4 };
const BACK = { minX: -4, maxX: 4, minZ: -18, maxZ: -12, h: 3.0 };
const ANNEX = { minX: 9, maxX: 13.4, minZ: -12, maxZ: -2, h: 3.4 };
const DOOR_HALF = 0.6; // backroom doorway half-width
const DELIVERY_SLOTS = [
  [1.05, -14.55], [0.35, -14.55], [1.75, -14.55],
  [1.05, -15.85], [0.35, -15.85], [1.75, -15.85]
];
const CAR_COLORS = ['#d8d8d8', '#9aa0a6', '#1f3d5c', '#7a1f1f', '#2e4d3a', '#c9b28a', '#2b2f36', '#e6d9c2'];

export class World {
  constructor(engine, bus, inventory) {
    this.engine = engine;
    this.scene = engine.scene;
    this.bus = bus;
    this.inventory = inventory;
    this.colliders = new Colliders();
    this.interactables = [];
    this.handlers = {};
    this.shelfInteractables = new Map();
    this.storageBins = new Map(); // pid -> { x, y, z, rotY, index }
    this.deliveryBoxes = []; // { key, supplierId, name, color, items, mesh, item }
    this.mats = this._createMaterials();
    this.signMats = new Map();
    this.shelves = new ShelfManager(this);
    this.annexColliders = [];
    this.timeOfDay = 10;
    this.doorOpen = true;
    this.doorAngle = 1.35;
    this.backDoorOpen = false;
    this.backDoorAngle = 0;
    this.expanded = false;
    this.decorOn = false;
    this.storeLights = [];
    this.allLights = {};
    this.traffic = [];
    this.shadowsDirty = true;
    this._buckets = new Map();
    this._carGeo = new Map();

    // Reused colour objects (no per-call allocation in setTime)
    this._sky = new THREE.Color();
    this._skyDay = new THREE.Color(0x7fb8ee);
    this._skySunset = new THREE.Color(0xe8905a);
    this._skyNight = new THREE.Color(0x0c1626);
    this._fog = new THREE.Fog(0x7fb8ee, 34, 92);

    this._buildGroundAndStreet();
    this._buildStoreShell();
    this._buildBackroom();
    this._buildFacade();
    this._buildNeighbours();
    this._buildCounter();
    this._buildBackroomFurniture();
    this._buildBins();
    this._buildAnnex();
    this._buildDecor();
    this._buildLights();
    this._buildInteractables();
    this._buildCars();
    this._flushMerged();
    this.setTime(10);
  }

  // ---------------------------------------------------------------- materials
  _createMaterials() {
    const std = (opts) => new THREE.MeshStandardMaterial(opts);
    return {
      floor: std({ map: floorTexture(), roughness: 0.58, metalness: 0.02 }),
      backFloor: std({ map: backroomFloorTexture(), roughness: 0.78 }),
      wall: std({ map: wallTexture(), roughness: 0.92 }),
      wallOuter: std({ map: brickTexture(), roughness: 0.95 }),
      neighbourA: std({ color: 0xd8c9ae, roughness: 0.95 }),
      neighbourB: std({ color: 0xc9b8a0, roughness: 0.95 }),
      ceiling: std({ color: 0xf5f2ea, roughness: 0.95, emissive: 0x4a4740, emissiveIntensity: 0.45 }),
      shelfMetal: std({ color: 0xb9c2cb, metalness: 0.18, roughness: 0.55 }),
      shelfBoard: std({ color: 0xd9d4ca, roughness: 0.8 }),
      fridgeBody: std({ color: 0xf2f5f7, metalness: 0.12, roughness: 0.38 }),
      fridgeShelf: std({ color: 0xc9d3da, metalness: 0.15, roughness: 0.45 }),
      darkMetal: std({ color: 0x4a515a, metalness: 0.3, roughness: 0.55 }),
      glass: std({ color: 0xbfe6ff, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.1, depthWrite: false }),
      doorGlass: std({ color: 0xcfe8f5, transparent: true, opacity: 0.32, roughness: 0.06, metalness: 0.2, side: THREE.DoubleSide }),
      hit: new THREE.MeshBasicMaterial({ visible: false }),
      wood: std({ color: 0x9c6f45, roughness: 0.82 }),
      counterTop: std({ color: 0xe9e4da, roughness: 0.35 }),
      cardbox: std({ color: 0xc9a26c, roughness: 0.9 }),
      asphalt: std({ map: asphaltTexture(), roughness: 0.95 }),
      sidewalk: std({ map: sidewalkTexture(), roughness: 0.9 }),
      lineWhite: std({ color: 0xf2efe6, roughness: 0.8 }),
      lineYellow: std({ color: 0xe8b23a, roughness: 0.8 }),
      curb: std({ color: 0xcfccc4, roughness: 0.85 }),
      roof: std({ color: 0x6c7076, roughness: 0.9 }),
      plantPot: std({ color: 0x8d5a3c, roughness: 0.85 }),
      leaf: std({ color: 0x2f7d3a, roughness: 0.8 }),
      rug: std({ color: 0x7a1f1f, roughness: 0.95 }),
      lightPanel: new THREE.MeshBasicMaterial({ color: 0xfff8e6 }),
      warmPanel: new THREE.MeshBasicMaterial({ color: 0xffe2b0 }),
      lampGlow: new THREE.MeshBasicMaterial({ color: 0xfff3c4 }),
      awning: std({ map: awningTexture(), roughness: 0.85 }),
      darkGlass: std({ color: 0x22313f, roughness: 0.25, metalness: 0.35 }),
      shutter: std({ map: shutterTexture(), roughness: 0.55, metalness: 0.35 }),
      acUnit: std({ color: 0xdfe3e6, roughness: 0.6, metalness: 0.2 }),
      poleWood: std({ color: 0x5b4632, roughness: 0.9 })
    };
  }

  signMaterial(key, text, opts) {
    if (!this.signMats.has(key)) {
      const map = textTexture(key, text, opts);
      this.signMats.set(key, new THREE.MeshStandardMaterial({ map, roughness: 0.65 }));
    }
    return this.signMats.get(key);
  }

  // ---------------------------------------------------------------- geometry helpers
  // Static geometry goes into per-material buckets and is merged into ONE mesh per material.
  _m(matKey, w, h, d, x, y, z, opts = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (opts.rotX) g.rotateX(opts.rotX);
    if (opts.rotY) g.rotateY(opts.rotY);
    if (opts.rotZ) g.rotateZ(opts.rotZ);
    g.translate(x, y, z);
    const cast = opts.cast !== false;
    const receive = opts.receive !== false;
    const key = `${matKey}|${cast ? 1 : 0}|${receive ? 1 : 0}`;
    let b = this._buckets.get(key);
    if (!b) {
      b = { mat: this.mats[matKey], geos: [], cast, receive };
      this._buckets.set(key, b);
    }
    b.geos.push(g);
  }

  _flushMerged() {
    for (const b of this._buckets.values()) {
      if (!b.geos.length) continue;
      const merged = mergeGeometries(b.geos, false);
      b.geos.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, b.mat);
      mesh.castShadow = b.cast;
      mesh.receiveShadow = b.receive;
      mesh.matrixAutoUpdate = false;
      this.scene.add(mesh);
    }
    this._buckets.clear();
  }

  _box(w, h, d, mat, x, y, z, parent = this.scene, opts = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.castShadow = opts.cast !== false;
    m.receiveShadow = opts.receive !== false;
    if (opts.rotX) m.rotation.x = opts.rotX;
    if (opts.rotY) m.rotation.y = opts.rotY;
    if (opts.rotZ) m.rotation.z = opts.rotZ;
    parent.add(m);
    return m;
  }

  _plane(w, d, mat, x, y, z, parent = this.scene, opts = {}) {
    const g = new THREE.PlaneGeometry(w, d);
    const m = new THREE.Mesh(g, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = opts.receive !== false;
    parent.add(m);
    return m;
  }

  // Axis-aligned wall. Merged into static buckets unless `regular` or `parent` is set.
  _wall(x1, z1, x2, z2, h, matKey, opts = {}) {
    const t = opts.thickness ?? 0.2;
    const alongX = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
    const w = alongX ? Math.abs(x2 - x1) : t;
    const d = alongX ? t : Math.abs(z2 - z1);
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    let mesh = null;
    if (opts.parent || opts.regular) {
      mesh = this._box(w, h, d, this.mats[matKey], cx, h / 2, cz, opts.parent || this.scene, { receive: true, cast: opts.cast !== false });
    } else {
      this._m(matKey, w, h, d, cx, h / 2, cz, { cast: opts.cast !== false });
    }
    let col = null;
    if (opts.collider !== false) {
      col = this.colliders.add(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, opts.tag || 'wall');
    }
    return { mesh, col };
  }

  addInteractable(item) {
    this.interactables.push(item);
    return item;
  }

  removeInteractable(item) {
    const i = this.interactables.indexOf(item);
    if (i >= 0) this.interactables.splice(i, 1);
  }

  // ---------------------------------------------------------------- ground & street
  _buildGroundAndStreet() {
    // Store floor (ceramic tiles)
    this._plane(STORE.maxX - STORE.minX, STORE.maxZ - STORE.minZ, this.mats.floor, 0, 0, -6);

    // --- near sidewalk (z 0..3.4) ---
    this._plane(46, 3.4, this.mats.sidewalk, 0, 0.005, 1.7);
    // curb stones along the road
    this._m('curb', 46, 0.18, 0.24, 0, 0.09, 3.46);
    // --- asphalt: parking strip (z 3.5..6) + two-lane road (z 6..14) ---
    this._plane(60, 10.7, this.mats.asphalt, 0, 0.001, 8.8);
    // far sidewalk (z 14.1..17.2) + curb
    this._plane(60, 3.1, this.mats.sidewalk, 0, 0.006, 15.65);
    this._m('curb', 60, 0.18, 0.24, 0, 0.09, 14.16);

    // --- road markings ---
    // solid edge lines of the carriageway
    this._m('lineWhite', 60, 0.012, 0.1, 0, 0.014, 6.35, { cast: false });
    this._m('lineWhite', 60, 0.012, 0.1, 0, 0.014, 13.65, { cast: false });
    // dashed centre line
    for (let x = -27; x <= 27; x += 3.6) {
      this._m('lineYellow', 1.8, 0.012, 0.14, x, 0.014, 10.0, { cast: false });
    }
    // parking bay separators along the store front (bays 4.8 m wide for parallel parking, z 3.75..5.85)
    for (let i = -3; i <= 3; i++) {
      this._m('lineWhite', 0.08, 0.012, 2.1, i * 4.8, 0.014, 4.8, { cast: false });
    }
    // zebra crossing in front of the shop (x -2.2..2.2 across the road)
    for (let x = -2.1; x <= 2.11; x += 1.05) {
      this._m('lineWhite', 0.52, 0.012, 7.2, x, 0.015, 10.0, { cast: false });
    }

    // --- street furniture ---
    // street lamp posts (one each side)
    for (const x of [-8.6, 8.6]) {
      this._m('darkMetal', 0.12, 5.2, 0.12, x, 2.6, 3.05);
      this._m('darkMetal', 1.2, 0.08, 0.12, x + (x < 0 ? 0.55 : -0.55), 5.15, 3.05);
      this._m('lampGlow', 0.36, 0.1, 0.22, x + (x < 0 ? 1.1 : -1.1), 5.05, 3.05, { cast: false });
      this.colliders.add(x - 0.14, x + 0.14, 2.9, 3.2, 'prop');
    }
    // wooden utility poles + overhead wires
    const poleMat = this.mats.poleWood;
    for (const x of [-15.5, 15.5]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 7.4, 8), poleMat);
      pole.position.set(x, 3.7, 3.25);
      pole.castShadow = true;
      this.scene.add(pole);
      this._m('poleWood', 0.09, 0.09, 1.7, x, 6.7, 3.25);
      this.colliders.add(x - 0.16, x + 0.16, 3.08, 3.42, 'prop');
    }
    const wirePts = [];
    for (const zOff of [-0.7, 0, 0.7]) {
      for (const x1 of [-15.5, 15.5]) {
        wirePts.push(x1, 6.65, 3.25 + zOff, -x1, 6.5, 3.25 + zOff);
      }
    }
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3));
    const wires = new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x1b1e22 }));
    this.scene.add(wires);
    // speed limit sign
    this._m('darkMetal', 0.07, 2.5, 0.07, 2.9, 1.25, 3.12);
    const sign = new THREE.Mesh(new THREE.CircleGeometry(0.33, 20), new THREE.MeshStandardMaterial({ map: speedSignTexture(), roughness: 0.6 }));
    sign.position.set(2.9, 2.55, 3.17);
    sign.rotation.y = Math.PI / 4; // readable from the road, not backwards
    this.scene.add(sign);

    // world bounds
    this.colliders.add(-21, -20, -20, 24, 'bound');
    this.colliders.add(20, 21, -20, 24, 'bound');
    this.colliders.add(-21, 21, 22.8, 23.8, 'bound');
    this.colliders.add(-21, 21, -19.5, -18.5, 'bound');
  }

  // ---------------------------------------------------------------- store shell
  _buildStoreShell() {
    const H = STORE.h;
    // Front wall with entrance opening x in [-0.95, 0.95]
    this._wall(-9.1, 0, -0.95, 0, H, 'wall', { tag: 'front' });
    this._wall(0.95, 0, 9.1, 0, H, 'wall', { tag: 'front' });
    this._m('wall', 1.9, H - 2.4, 0.2, 0, 2.4 + (H - 2.4) / 2, 0);
    // Left wall
    this._wall(-9, 0, -9, -12, H, 'wall', { tag: 'left' });
    // Back wall (shared with backroom) with narrowed doorway x in [-0.6, 0.6]
    this._wall(-9.1, -12, -DOOR_HALF, -12, H, 'wall', { tag: 'back' });
    this._wall(DOOR_HALF, -12, 9.1, -12, H, 'wall', { tag: 'back' });
    this._m('wall', DOOR_HALF * 2, H - 2.2, 0.2, 0, 2.2 + (H - 2.2) / 2, -11.95);
    // Right wall: real mesh while not expanded (hidden when the annex opens)
    this.rightWall = this._wall(9, 0, 9, -12, H, 'wall', { tag: 'rwall', regular: true });
    // Store ceiling + roof slab + parapet
    this._plane(18.4, 12.4, this.mats.ceiling, 0, H, -6).rotation.x = Math.PI / 2;
    this._m('roof', 19.8, 0.25, 13.2, 0.9, H + 0.55, -5.9);
    this._m('wallOuter', 0.2, 0.5, 12.2, -9.1, H + 0.9, -6);
    this._m('wallOuter', 0.2, 0.5, 12.2, 9.1, H + 0.9, -6);
    // Ceiling light panels (emissive, merged as non-casting)
    const lp = [[-5.5, -3.2], [5.0, -3.2], [-5.5, -8.5], [5.0, -8.5], [0, -5.8], [0, -10.4]];
    for (const [x, z] of lp) this._m('lightPanel', 1.5, 0.04, 0.32, x, H - 0.03, z, { cast: false, receive: false });
  }

  _buildBackroom() {
    const H = BACK.h;
    this._plane(BACK.maxX - BACK.minX, BACK.maxZ - BACK.minZ, this.mats.backFloor, 0, 0.004, -15);
    // Left, right, back walls
    this._wall(-4, -12, -4, -18, H, 'wall', { tag: 'bwall' });
    this._wall(4, -12, 4, -18, H, 'wall', { tag: 'bwall' });
    this._wall(-4, -18, 4, -18, H, 'wall', { tag: 'bwall' });
    // Front wall segments around the (narrowed) doorway
    this._wall(-4, -12, -DOOR_HALF, -12, H, 'wall', { tag: 'bwall', thickness: 0.24 });
    this._wall(DOOR_HALF, -12, 4, -12, H, 'wall', { tag: 'bwall', thickness: 0.24 });
    this._plane(8.2, 6.2, this.mats.ceiling, 0, H, -15).rotation.x = Math.PI / 2;
    this._m('roof', 8.6, 0.2, 6.6, 0, H + 0.3, -15);
    this._m('lightPanel', 1.2, 0.04, 0.3, 0, H - 0.03, -15, { cast: false, receive: false });

    // Storage racks (static, merged)
    const rackMat = 'shelfMetal';
    for (const y of [0.28, 0.93, 1.58]) this._m(rackMat, 7.8, 0.04, 0.65, 0, y, -17.62);
    for (const x of [-3.85, -1.3, 1.3, 3.85]) this._m(rackMat, 0.06, 1.85, 0.06, x, 0.925, -17.3);
    this._m(rackMat, 7.8, 0.06, 0.06, 0, 1.82, -17.3);
    for (const y of [0.28, 0.93, 1.58]) this._m(rackMat, 0.65, 0.04, 3.2, 3.68, y, -15.5);
    for (const z of [-13.92, -15.5, -17.08]) this._m(rackMat, 0.06, 1.85, 0.06, 3.4, 0.925, z);
    this.colliders.add(-3.95, 3.95, -18, -17.26, 'rack');
    this.colliders.add(3.32, 4.02, -17.1, -13.9, 'rack');
    // Receiving pallets
    this._m('wood', 1.5, 0.1, 0.9, 1.05, 0.05, -14.55, { cast: false });
    this._m('wood', 1.5, 0.1, 0.9, 1.05, 0.05, -15.85, { cast: false });
    // Receiving area floor sign
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.42), this.signMaterial('recv', 'منطقة استلام الطلبات', { w: 384, h: 80, bg: '#1f3d2b', fg: '#ffe9a8', size: 34 }));
    sign.rotation.x = -Math.PI / 2;
    sign.rotation.z = Math.PI;
    sign.position.set(1.05, 0.012, -13.55);
    this.scene.add(sign);

    // --- backroom service door (interactive, hinges at x = -DOOR_HALF) ---
    const H2 = 2.2;
    this._m('darkMetal', 0.1, H2, 0.26, -DOOR_HALF - 0.03, H2 / 2, -12.0);
    this._m('darkMetal', 0.1, H2, 0.26, DOOR_HALF + 0.03, H2 / 2, -12.0);
    this._m('darkMetal', DOOR_HALF * 2 + 0.16, 0.1, 0.26, 0, H2 + 0.02, -12.0);
    this.backDoorGroup = new THREE.Group();
    this.backDoorGroup.position.set(-DOOR_HALF + 0.02, 0, -12.0);
    this.scene.add(this.backDoorGroup);
    const leafGeo = mergeColored([
      { geo: B(1.14, 2.19, 0.045), color: '#3f6b57', pos: [0.58, 1.095, 0] },
      { geo: B(1.14, 0.14, 0.06), color: '#2f5343', pos: [0.58, 0.3, 0] },
      { geo: B(1.14, 0.12, 0.06), color: '#2f5343', pos: [0.58, 1.95, 0] },
      { geo: B(0.5, 0.3, 0.012), color: '#cfe3d8', pos: [0.58, 1.42, 0.03] },
      { geo: B(0.6, 0.07, 0.07), color: '#d5dadf', pos: [0.58, 1.05, 0.05] }
    ]);
    const leaf = new THREE.Mesh(leafGeo, propMaterial);
    leaf.castShadow = true;
    this.backDoorGroup.add(leaf);
    // handle on the free edge
    this._box(0.05, 0.22, 0.12, this.mats.darkMetal, 1.06, 1.05, 0, this.backDoorGroup);
    this.backDoorCollider = this.colliders.add(-DOOR_HALF, DOOR_HALF, -12.12, -11.88, 'bdoor');
    this.backDoorCollider.enabled = true;
  }

  // ---------------------------------------------------------------- facade, awning, entrance doors
  _buildFacade() {
    const H = 4.2;
    // Facade panels around the door
    this._m('wallOuter', 8.15, H, 0.22, -5.075, H / 2, 0.11);
    this._m('wallOuter', 8.15, H, 0.22, 5.075, H / 2, 0.11);
    this._m('wallOuter', 1.95, H - 2.45, 0.22, 0, 2.45 + (H - 2.45) / 2, 0.11);
    this._m('wallOuter', 0.2, H, 12.2, -9.1, H / 2, -6);
    // Store sign
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 1.15), this.signMaterial('storesign', 'سوبرماركت الرافدين', { w: 768, h: 128, bg: '#0e3b2e', fg: '#ffd97a', size: 72, sub: 'IRAQI SUPERMARKET — بغداد' }));
    sign.position.set(0, 3.3, 0.24);
    this.scene.add(sign);
    // Windows (lit from inside at night)
    const winMat = new THREE.MeshStandardMaterial({ color: 0x7fa8c4, roughness: 0.08, metalness: 0.3, emissive: 0xffc27a, emissiveIntensity: 0.12 });
    this.windows = [
      this._box(3.2, 1.6, 0.06, winMat, -5.3, 1.75, 0.25, this.scene, { cast: false }),
      this._box(3.2, 1.6, 0.06, winMat, 5.3, 1.75, 0.25, this.scene, { cast: false })
    ];
    // Window frames + mullions (merged aluminium)
    for (const cx of [-5.3, 5.3]) {
      this._m('curb', 3.36, 0.1, 0.14, cx, 2.58, 0.27);
      this._m('curb', 3.36, 0.1, 0.14, cx, 0.92, 0.27);
      this._m('curb', 0.1, 1.76, 0.14, cx - 1.63, 1.75, 0.27);
      this._m('curb', 0.1, 1.76, 0.14, cx + 1.63, 1.75, 0.27);
      this._m('curb', 0.07, 1.66, 0.12, cx, 1.75, 0.27);
    }
    // AC outdoor units on the facade
    for (const x of [-7.6, 7.6]) {
      this._m('acUnit', 0.85, 0.58, 0.34, x, 3.0, 0.42);
      this._m('darkMetal', 0.5, 0.36, 0.02, x - 0.08, 3.0, 0.6);
      this._m('darkMetal', 0.04, 0.5, 0.3, x - 0.46, 2.72, 0.36);
      this._m('darkMetal', 0.04, 0.5, 0.3, x + 0.46, 2.72, 0.36);
    }
    // Striped awning over the entrance
    this._m('awning', 4.4, 0.06, 1.15, 0, 2.72, 0.72, { rotX: 0.2 });
    this._m('darkMetal', 0.05, 0.05, 1.12, -2.15, 2.54, 0.7, { rotX: 0.2 });
    this._m('darkMetal', 0.05, 0.05, 1.12, 2.15, 2.54, 0.7, { rotX: 0.2 });
    // Door frame (aluminium posts + header + threshold)
    const frame = [
      { geo: B(0.12, 2.45, 0.3), color: '#8e979f', pos: [-1.0, 1.225, 0.03] },
      { geo: B(0.12, 2.45, 0.3), color: '#8e979f', pos: [1.0, 1.225, 0.03] },
      { geo: B(2.12, 0.14, 0.3), color: '#8e979f', pos: [0, 2.42, 0.03] },
      { geo: B(2.05, 0.03, 0.42), color: '#b9c0c6', pos: [0, 0.015, 0.06] }
    ];
    const frameMesh = new THREE.Mesh(mergeColored(frame), propMaterial);
    frameMesh.castShadow = true;
    this.scene.add(frameMesh);
    // Entrance mat
    this._m('rug', 2.2, 0.015, 1.0, 0, 0.012, 0.75, { cast: false });

    // --- double glass door leaves ---
    const buildLeaf = (w, h, dir) => {
      // dir = +1: leaf extends +X from hinge (left leaf); -1: extends -X (right leaf)
      const parts = [
        { geo: B(w, 0.1, 0.06), color: '#8e979f', pos: [dir * w / 2, h - 0.05, 0] },
        { geo: B(w, 0.16, 0.06), color: '#8e979f', pos: [dir * w / 2, 0.08, 0] },
        { geo: B(0.07, h, 0.06), color: '#8e979f', pos: [dir * 0.035, h / 2, 0] },
        { geo: B(0.07, h, 0.06), color: '#8e979f', pos: [dir * (w - 0.035), h / 2, 0] },
        { geo: B(w - 0.16, 0.24, 0.014), color: '#b4bcc2', pos: [dir * w / 2, 0.3, 0.034] },
        // vertical pull handles, both faces
        { geo: B(0.035, 0.72, 0.04), color: '#4d565f', pos: [dir * (w - 0.14), 1.15, 0.06] },
        { geo: B(0.035, 0.72, 0.04), color: '#4d565f', pos: [dir * (w - 0.14), 1.15, -0.06] },
        { geo: B(0.03, 0.03, 0.06), color: '#4d565f', pos: [dir * (w - 0.14), 1.46, 0.03] },
        { geo: B(0.03, 0.03, 0.06), color: '#4d565f', pos: [dir * (w - 0.14), 0.84, 0.03] }
      ];
      const frameGeo = mergeColored(parts);
      const g = new THREE.Group();
      const frame = new THREE.Mesh(frameGeo, propMaterial);
      frame.castShadow = true;
      g.add(frame);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.14, h - 0.26), this.mats.doorGlass);
      glass.position.set(dir * w / 2, h / 2, 0);
      g.add(glass);
      return g;
    };
    const DW = 0.9, DH = 2.3;
    this.doorLeft = buildLeaf(DW, DH, 1);
    this.doorLeft.position.set(-0.93, 0, 0.03);
    this.scene.add(this.doorLeft);
    this.doorRight = buildLeaf(DW, DH, -1);
    this.doorRight.position.set(0.93, 0, 0.03);
    this.scene.add(this.doorRight);
    // "ادخل" decal on the left leaf and open/closed sign on the right leaf (both swing with their leaf)
    const enter = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.22), new THREE.MeshBasicMaterial({ map: textTexture('doorsignEnter', 'ادخل', { w: 192, h: 96, bg: '#0e3b2e', fg: '#ffd97a', size: 46 }), transparent: true }));
    enter.position.set(0.47, 1.56, 0.046);
    this.doorLeft.add(enter);
    this.openSignMat = new THREE.MeshBasicMaterial({ map: openSignTexture(true), transparent: true });
    this.openSign = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.28), this.openSignMat);
    this.openSign.position.set(-0.46, 1.58, 0.046);
    this.doorRight.add(this.openSign);
    this.doorCollider = this.colliders.add(-0.95, 0.95, -0.08, 0.14, 'door');
  }

  // ---------------------------------------------------------------- neighbouring buildings
  _buildNeighbours() {
    // Left neighbour: fabric shop with closed roller shutter
    this._m('neighbourA', 6.75, 4.8, 7.98, -12.62, 2.4, -4.01);
    this._m('neighbourA', 6.95, 0.3, 8.18, -12.62, 4.9, -4.01);
    this.colliders.add(-16.2, -9.1, -8, 0.02, 'neighbor');
    const shutterMat = this.mats.shutter;
    const mkShutter = (w, h, x, y, z, ry = 0) => {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), shutterMat);
      s.position.set(x, y, z);
      s.rotation.y = ry;
      this.scene.add(s);
      return s;
    };
    mkShutter(3.2, 2.7, -12.6, 1.36, 0.03);
    // shutter housing box + sign + AC
    this._m('darkMetal', 3.4, 0.28, 0.24, -12.6, 2.86, 0.1);
    const s1 = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.8), this.signMaterial('signFabric', 'محل أبو علي للأقمشة', { w: 512, h: 96, bg: '#3a2a6b', fg: '#ffe9a8', size: 46 }));
    s1.position.set(-12.6, 3.62, 0.03);
    this.scene.add(s1);
    this._m('acUnit', 0.8, 0.55, 0.32, -10.3, 3.2, 0.18);
    this._m('darkMetal', 0.04, 0.3, 0.32, -10.62, 2.78, 0.17);
    this._m('darkMetal', 0.04, 0.3, 0.32, -9.98, 2.78, 0.17);
    // Right side: fence closing the annex courtyard + pharmacy next door
    this._m('neighbourA', 4.3, 1.9, 0.2, 11.25, 0.95, -0.12);
    this._m('neighbourA', 0.3, 2.2, 0.3, 9.25, 1.1, -0.12);
    this._m('neighbourA', 0.3, 2.2, 0.3, 13.25, 1.1, -0.12);
    this._m('darkMetal', 1.2, 1.5, 0.06, 11.25, 0.9, 0.0);
    this.colliders.add(9.1, 13.4, -0.26, 0.04, 'fence');
    this._m('neighbourB', 5.6, 5.4, 6.0, 16.3, 2.7, -3.02);
    this._m('neighbourB', 5.8, 0.3, 6.2, 16.3, 5.5, -3.02);
    this.colliders.add(13.4, 19.2, -6, 0.02, 'neighbor');
    mkShutter(3.4, 2.8, 16.2, 1.42, 0.03);
    this._m('darkMetal', 3.6, 0.28, 0.24, 16.2, 2.95, 0.1);
    const s2 = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 0.8), this.signMaterial('signPharm', 'صيدلية الرشيد', { w: 512, h: 96, bg: '#0f5132', fg: '#eafff2', size: 48 }));
    s2.position.set(16.2, 3.9, 0.03);
    this.scene.add(s2);
    // green cross sign
    this._m('leaf', 0.14, 0.5, 0.08, 14.4, 3.9, 0.14);
    this._m('leaf', 0.5, 0.14, 0.08, 14.4, 3.9, 0.14);

    // --- buildings across the road ---
    this._m('neighbourA', 13, 6.2, 5.6, -11.5, 3.1, 20.15);
    this._m('neighbourB', 15, 7.0, 5.6, 10.5, 3.5, 20.15);
    this.colliders.add(-18.2, -4.9, 17.3, 23, 'neighbor');
    this.colliders.add(3.0, 18.2, 17.3, 23, 'neighbor');
    // shutters + signs + dark windows for the far blocks
    mkShutter(3.0, 2.6, -15.5, 1.34, 17.32, Math.PI);
    mkShutter(3.0, 2.6, -11.0, 1.34, 17.32, Math.PI);
    mkShutter(3.2, 2.6, 7.0, 1.34, 17.32, Math.PI);
    mkShutter(3.2, 2.6, 11.8, 1.34, 17.32, Math.PI);
    const farSigns = [
      ['farRest', 'مطعم دجلة', -15.5, 3.3, '#7a1f1f'],
      ['farMobile', 'موبايلات النور', -11.0, 3.3, '#123a5c'],
      ['farBakery', 'مخبز الحارة', 7.0, 3.3, '#3a2a6b'],
      ['farTailor', 'خياطة الأصيل', 11.8, 3.3, '#2e4d3a']
    ];
    for (const [key, text, x, y, bg] of farSigns) {
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.62), this.signMaterial(key, text, { w: 384, h: 80, bg, fg: '#ffe9a8', size: 42 }));
      sg.position.set(x, y, 17.3);
      sg.rotation.y = Math.PI;
      this.scene.add(sg);
    }
    // upper-floor windows (merged dark glass)
    for (const x of [-16.5, -13.8, -11.1, -8.4, -6.2, 5.2, 8.2, 11.2, 14.2, 16.8]) {
      this._m('darkGlass', 1.4, 1.5, 0.08, x, 5.0, 17.27);
    }
  }

  // ---------------------------------------------------------------- cashier counter
  _buildCounter() {
    this._m('wood', 2.5, 1.0, 0.9, 3.6, 0.5, -2.0);
    this._m('counterTop', 2.6, 0.06, 0.98, 3.6, 1.03, -2.0);
    this.colliders.add(2.35, 4.85, -2.45, -1.55, 'counter');
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.19), this.signMaterial('counterSign', '☺ أهلاً وسهلاً بكم', { w: 384, h: 48, bg: '#0e3b2e', fg: '#ffd97a', size: 26 }));
    panel.position.set(3.6, 0.78, -1.54);
    this.scene.add(panel);
    // Register
    this._m('darkMetal', 0.46, 0.1, 0.36, 3.6, 1.11, -2.1);
    this._m('darkMetal', 0.42, 0.28, 0.04, 3.6, 1.3, -2.17, { rotX: 0.35 });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.22), new THREE.MeshBasicMaterial({ map: textTexture('regscreen', 'الكاشير', { w: 192, h: 96, bg: '#0c2a1f', fg: '#4dffa6', size: 42 }) }));
    scr.position.set(3.6, 1.3, -2.19);
    scr.rotation.x = 0.35;
    scr.rotation.y = Math.PI;
    this.scene.add(scr);
    this._m('darkMetal', 0.36, 0.2, 0.03, 3.6, 1.28, -1.86);
    const cdisp = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.16), new THREE.MeshBasicMaterial({ map: textTexture('custdisp', 'أهلاً بكم', { w: 192, h: 96, bg: '#0c2a1f', fg: '#ffe082', size: 36 }) }));
    cdisp.position.set(3.6, 1.28, -1.84);
    this.scene.add(cdisp);
    this._m('fridgeBody', 0.16, 0.06, 0.12, 3.95, 1.09, -2.05);
  }

  _buildBackroomFurniture() {
    // Suppliers / orders PC desk at (-2.4, -13.05)
    this._m('wood', 1.2, 0.06, 0.6, -2.4, 0.75, -13.05);
    for (const [x, z] of [[-2.92, -13.28], [-1.88, -13.28], [-2.92, -12.82], [-1.88, -12.82]]) {
      this._m('darkMetal', 0.06, 0.75, 0.06, x, 0.375, z);
    }
    this._m('darkMetal', 0.52, 0.36, 0.04, -2.4, 1.05, -13.3);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.3), new THREE.MeshBasicMaterial({ map: textTexture('pcscreen', 'المجهزون', { w: 192, h: 128, bg: '#101c2c', fg: '#6fd3ff', size: 40, sub: 'اضغط E للطلب' }) }));
    scr.position.set(-2.4, 1.05, -13.275);
    this.scene.add(scr);
    this._m('fridgeShelf', 0.5, 0.03, 0.18, -2.4, 0.79, -12.78);
    this.colliders.add(-3.0, -1.8, -13.35, -12.75, 'prop');
  }

  // ---------------------------------------------------------------- 40 storage bins (instanced boxes + atlas labels)
  _buildBins() {
    const atlas = binAtlas();
    const list = PRODUCTS;
    const binGeo = new THREE.BoxGeometry(0.42, 0.5, 0.36);
    const inst = new THREE.InstancedMesh(binGeo, this.mats.cardbox, list.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    const labels = [];
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3(1, 1, 1);
    const eul = new THREE.Euler();
    list.forEach((p, i) => {
      let x, z, y, rotY;
      if (i < 28) {
        const tier = Math.floor(i / 14);
        const col = i % 14;
        x = -3.25 + col * 0.5;
        z = -17.62;
        y = 0.3 + tier * 0.65 + 0.25;
        rotY = 0;
      } else {
        const j = i - 28;
        const tier = Math.floor(j / 6);
        const col = j % 6;
        x = 3.62;
        z = -16.7 + col * 0.5;
        y = 0.3 + tier * 0.65 + 0.25;
        rotY = -Math.PI / 2;
      }
      pos.set(x, y, z);
      eul.set(0, rotY, 0);
      q.setFromEuler(eul);
      m4.compose(pos, q, scl);
      inst.setMatrixAt(i, m4);
      this.storageBins.set(p.id, { x, y, z, rotY, index: i });
      // label plane in world space, UVs mapped to this product's atlas cell
      const g = new THREE.PlaneGeometry(0.38, 0.19);
      const c = Math.cos(rotY);
      const s = Math.sin(rotY);
      const lz = 0.183;
      g.rotateY(rotY);
      g.translate(x + lz * s, y + 0.03, z + lz * c);
      const uv = g.attributes.uv;
      const [u0, v0, u1, v1] = binCellUV(i, atlas);
      uv.setXY(0, u0, v1);
      uv.setXY(1, u1, v1);
      uv.setXY(2, u0, v0);
      uv.setXY(3, u1, v0);
      labels.push(g);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.matrixAutoUpdate = false;
    this.scene.add(inst);
    this.binInstances = inst;
    const merged = mergeGeometries(labels, false);
    labels.forEach((g) => g.dispose());
    const labelMesh = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ map: atlas.texture }));
    labelMesh.matrixAutoUpdate = false;
    this.scene.add(labelMesh);
    const item = {
      id: 'bins',
      kind: 'bin',
      mesh: inst,
      maxDist: 2.5,
      label: (hit) => {
        const pid = list[hit.instanceId]?.id;
        return pid && this.handlers.binLabel ? this.handlers.binLabel(pid) : '';
      },
      interact: (hit) => {
        const pid = list[hit.instanceId]?.id;
        if (pid) this.handlers.bin?.(pid);
      },
      enabled: () => true
    };
    inst.userData.interactable = item;
    this.addInteractable(item);
  }

  _buildAnnex() {
    const g = new THREE.Group();
    g.visible = false;
    this.scene.add(g);
    this.annexGroup = g;
    const { minX, maxX, minZ, maxZ, h } = ANNEX;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const w = maxX - minX;
    const d = maxZ - minZ;
    const floorMat = this.mats.floor.clone();
    floorMat.map = floorTexture().clone();
    floorMat.map.repeat.set(3, 5);
    floorMat.map.needsUpdate = true;
    this._plane(w, d, floorMat, cx, 0.003, cz, g);
    this._plane(w, d, this.mats.ceiling, cx, h, cz, g).rotation.x = Math.PI / 2;
    const wallDefs = [
      [minX, minZ, maxX, minZ],
      [minX, maxZ, maxX, maxZ],
      [maxX, minZ, maxX, maxZ],
      [minX, maxZ, minX, 0],
      [minX, minZ, minX, -11.0]
    ];
    for (const [x1, z1, x2, z2] of wallDefs) {
      const r = this._wall(x1, z1, x2, z2, h, 'wall', { parent: g, collider: false });
      const alongX = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
      const halfW = alongX ? Math.abs(x2 - x1) / 2 : 0.1;
      const halfD = alongX ? 0.1 : Math.abs(z2 - z1) / 2;
      const col = this.colliders.add(r.mesh.position.x - halfW, r.mesh.position.x + halfW, r.mesh.position.z - halfD, r.mesh.position.z + halfD, 'annex');
      col.enabled = false;
      this.annexColliders.push(col);
    }
    this._box(w + 0.6, 0.25, d + 0.6, this.mats.roof, cx, h + 0.55, cz, g);
    this._box(1.5, 0.04, 0.32, this.mats.lightPanel, cx, h - 0.03, cz, g, { cast: false, receive: false });
  }

  _buildDecor() {
    const g = new THREE.Group();
    g.visible = false;
    this.scene.add(g);
    this.decorGroup = g;
    for (const [x, z] of [[-8.35, -1.0], [8.35, -1.0], [1.6, -11.35], [8.3, -11.3]]) {
      this._box(0.45, 0.5, 0.45, this.mats.plantPot, x, 0.25, z, g);
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 1), this.mats.leaf);
      bush.position.set(x, 0.82, z);
      bush.castShadow = true;
      g.add(bush);
    }
    const posters = [
      { key: 'p1', title: 'عروض الأسبوع', sub: 'أسعار تناسب الجميع', bg: '#7a1f1f', x: -5.4, y: 2.0, z: -0.13, rotY: 0 },
      { key: 'p2', title: 'توصيل سريع', sub: 'داخل الحي مجاناً', bg: '#123a5c', x: 5.4, y: 2.0, z: -0.13, rotY: 0 },
      { key: 'p3', title: 'بضاعة أصلية', sub: 'من أفضل المجهزين', bg: '#3a2a6b', x: 5.8, y: 2.1, z: -11.86, rotY: Math.PI }
    ];
    for (const p of posters) {
      const mat = new THREE.MeshStandardMaterial({ map: posterTexture(p.key, p.title, p.sub, p.bg), roughness: 0.7 });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1), mat);
      mesh.position.set(p.x, p.y, p.z);
      mesh.rotation.y = p.rotY;
      g.add(mesh);
    }
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), this.mats.rug);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.012, -1.6);
    g.add(rug);
    for (const [x, z] of [[-3.0, -6.5], [3.0, -6.5]]) {
      this._box(2.2, 0.04, 0.14, this.mats.warmPanel, x, STORE.h - 0.06, z, g, { cast: false, receive: false });
    }
  }

  _buildLights() {
    const hemi = new THREE.HemisphereLight(0xdfefff, 0x8f867a, 0.8);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -24;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 90;
    sun.shadow.bias = -0.0007;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);
    this.scene.add(sun.target);
    sun.target.position.set(0, 0, -4);
    this.allLights.sun = sun;
    this.allLights.hemi = hemi;

    // Order matters: the first N lights are the ones enabled at lower quality presets,
    // so they are arranged diagonally for the widest coverage with 2 lights.
    const positions = [[-4.6, -3.4], [4.6, -8.6], [4.6, -3.4], [-4.6, -8.6]];
    for (const [x, z] of positions) {
      const l = new THREE.PointLight(0xfff1d8, 0, 15, 1.7);
      l.position.set(x, 3.15, z);
      this.scene.add(l);
      this.storeLights.push(l);
    }
    const back = new THREE.PointLight(0xfff4e0, 24, 10, 1.8);
    back.position.set(0, 2.7, -15.2);
    this.scene.add(back);
    this.allLights.back = back;
    const annex = new THREE.PointLight(0xfff1d8, 0, 11, 1.7);
    annex.position.set(11.2, 3.1, -7);
    this.scene.add(annex);
    this.allLights.annex = annex;
    // street lamps (two) + shopfront light
    const street = new THREE.PointLight(0xffd9a0, 0, 22, 2);
    street.position.set(-7.5, 4.8, 3.4);
    this.scene.add(street);
    this.allLights.street = street;
    const street2 = new THREE.PointLight(0xffd9a0, 0, 22, 2);
    street2.position.set(7.5, 4.8, 3.4);
    this.scene.add(street2);
    this.allLights.street2 = street2;
  }

  _buildInteractables() {
    // Register
    const regHit = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.95, 0.85), this.mats.hit);
    regHit.position.set(3.6, 1.35, -2.05);
    this.scene.add(regHit);
    this.registerHit = regHit;
    regHit.userData.interactable = this.addInteractable({
      id: 'register', kind: 'register', mesh: regHit, maxDist: 3.0,
      label: () => (this.handlers.registerLabel ? this.handlers.registerLabel() : 'فتح الكاشير'),
      interact: () => this.handlers.register?.(),
      enabled: () => true
    });
    // Close-day wall panel next to the door (inside)
    const panelMat = new THREE.MeshStandardMaterial({ map: textTexture('closepanel', 'إغلاق المتجر', { w: 192, h: 192, bg: '#5c1616', fg: '#ffe1b0', size: 30, sub: 'إنهاء اليوم' }), roughness: 0.6 });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.05), panelMat);
    panel.position.set(-1.75, 1.5, -0.14);
    this.scene.add(panel);
    panel.userData.interactable = this.addInteractable({
      id: 'closeday', kind: 'closeday', mesh: panel, maxDist: 2.4,
      label: () => (this.handlers.closeDayLabel ? this.handlers.closeDayLabel() : 'إغلاق المتجر وإنهاء اليوم'),
      interact: () => this.handlers.closeDay?.(),
      enabled: () => true
    });
    // Suppliers PC in backroom
    const pcHit = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 0.9), this.mats.hit);
    pcHit.position.set(-2.4, 0.85, -13.05);
    this.scene.add(pcHit);
    pcHit.userData.interactable = this.addInteractable({
      id: 'pc', kind: 'pc', mesh: pcHit, maxDist: 2.4,
      label: () => 'جهاز المجهزين والطلبات',
      interact: () => this.handlers.pc?.(),
      enabled: () => true
    });
    // Entrance door hit box
    const doorHit = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.4, 0.5), this.mats.hit);
    doorHit.position.set(0, 1.2, 0.05);
    this.scene.add(doorHit);
    doorHit.userData.interactable = this.addInteractable({
      id: 'door', kind: 'door', mesh: doorHit, maxDist: 2.5,
      label: () => (this.doorOpen ? 'إغلاق باب المتجر' : 'فتح باب المتجر'),
      interact: () => this.handlers.door?.(),
      enabled: () => true
    });
    // Backroom service door hit box
    const bdoorHit = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.2, 0.5), this.mats.hit);
    bdoorHit.position.set(0, 1.1, -12.0);
    this.scene.add(bdoorHit);
    bdoorHit.userData.interactable = this.addInteractable({
      id: 'bdoor', kind: 'bdoor', mesh: bdoorHit, maxDist: 2.4,
      label: () => (this.backDoorOpen ? 'إغلاق باب المخزن' : 'فتح باب المخزن'),
      interact: () => this.handlers.bdoor?.(),
      enabled: () => true
    });
  }

  // ---------------------------------------------------------------- cars
  _carGeometry(color) {
    if (this._carGeo.has(color)) return this._carGeo.get(color);
    const parts = [
      { geo: B(3.5, 0.52, 1.5), color, pos: [0, 0.62, 0] },
      { geo: B(1.78, 0.42, 1.36), color: '#16222e', pos: [-0.15, 1.08, 0] },
      { geo: B(1.92, 0.09, 1.42), color, pos: [-0.15, 1.33, 0] },
      { geo: B(0.16, 0.24, 1.52), color: '#2a2d31', pos: [1.76, 0.5, 0] },
      { geo: B(0.16, 0.24, 1.52), color: '#2a2d31', pos: [-1.76, 0.5, 0] },
      { geo: B(0.05, 0.12, 0.3), color: '#fff3c4', pos: [1.77, 0.74, 0.52] },
      { geo: B(0.05, 0.12, 0.3), color: '#fff3c4', pos: [1.77, 0.74, -0.52] },
      { geo: B(0.05, 0.12, 0.3), color: '#d32f2f', pos: [-1.77, 0.74, 0.52] },
      { geo: B(0.05, 0.12, 0.3), color: '#d32f2f', pos: [-1.77, 0.74, -0.52] }
    ];
    for (const wx of [-1.12, 1.12]) {
      for (const wz of [-0.72, 0.72]) {
        parts.push({ geo: C(0.31, 0.31, 0.22, 12), color: '#151515', pos: [wx, 0.31, wz], rot: [0, 0, Math.PI / 2] });
        parts.push({ geo: C(0.15, 0.15, 0.24, 8), color: '#9aa0a6', pos: [wx, 0.31, wz], rot: [0, 0, Math.PI / 2] });
      }
    }
    const geo = mergeColored(parts);
    this._carGeo.set(color, geo);
    return geo;
  }

  _buildCars() {
    // Parked cars along the kerb, centred in the 4.8 m bays (centre bay left empty for the crossing)
    const parked = [[-7.2, 'hatchback-sports'], [7.2, 'sedan'], [12.0, 'suv'], [-12.0, 'van']];
    for (const [x, model] of parked) {
      const mesh = this._makeCar(model, '#d8d8d8');
      mesh.position.set(x, 0, 4.75);
      mesh.rotation.y = Math.PI; // model front is +X; parked cars face -X
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      this.scene.add(mesh);
      this.colliders.add(x - 2.1, x + 2.1, 3.62, 5.88, 'car');
    }
    // Moving traffic: near lane (z 8) travels -X, far lane (z 12) travels +X
    const lanes = [
      { z: 8.0, dir: -1, speed: 8.5, offset: 10, model: 'taxi', color: '#d8b53a' },
      { z: 12.0, dir: 1, speed: 7.2, offset: 36, model: 'delivery', color: '#2e4d3a' }
    ];
    for (const ln of lanes) {
      const mesh = this._makeCar(ln.model, ln.color);
      mesh.position.set(0, 0, ln.z);
      mesh.rotation.y = ln.dir < 0 ? Math.PI : 0;
      mesh.castShadow = false;
      this.scene.add(mesh);
      this.traffic.push({ mesh, ...ln, t: ln.offset });
    }
  }

  // Kenney Car Kit model when the pack is loaded, otherwise the procedural box car.
  _makeCar(model, fallbackColor) {
    const entry = ModelLibrary.car(model);
    if (entry) {
      const mesh = new THREE.Mesh(entry.geometry, ModelLibrary.carMat);
      mesh.castShadow = true;
      return mesh;
    }
    const mesh = new THREE.Mesh(this._carGeometry(fallbackColor), carMaterial);
    mesh.castShadow = true;
    return mesh;
  }

  // ---------------------------------------------------------------- shelves
  registerShelf(shelf) {
    const item = {
      id: `shelf:${shelf.id}`, kind: 'shelf', mesh: shelf.hitMesh, shelf, maxDist: 2.7,
      label: (hit) => (this.handlers.shelfLabel ? this.handlers.shelfLabel(shelf, hit) : ''),
      interact: (hit) => this.handlers.shelf?.(shelf, hit),
      enabled: () => true
    };
    shelf.hitMesh.userData.interactable = item;
    this.shelfInteractables.set(shelf.id, item);
    this.addInteractable(item);
    const aabb = shelf.worldAABB();
    shelf.collider = this.colliders.add(aabb.minX, aabb.maxX, aabb.minZ, aabb.maxZ, 'shelf');
  }

  unregisterShelf(shelf) {
    const item = this.shelfInteractables.get(shelf.id);
    if (item) {
      this.removeInteractable(item);
      this.shelfInteractables.delete(shelf.id);
    }
    if (shelf.collider) {
      this.colliders.remove(shelf.collider);
      shelf.collider = null;
    }
  }

  onShelvesChanged() {
    this.refreshProducts();
    this.shadowsDirty = true;
    this.bus.emit('shelves:changed');
  }

  refreshProducts() {
    const byPid = new Map();
    for (const shelf of this.shelves.list()) {
      const rotY = shelf.group.rotation.y;
      const c = Math.cos(rotY);
      const s = Math.sin(rotY);
      for (let i = 0; i < shelf.slots.length; i++) {
        const slot = shelf.slots[i];
        if (!slot || slot.count <= 0) continue;
        const product = PRODUCT_MAP[slot.pid];
        if (!product) continue;
        const shown = Math.min(slot.count, CONFIG.SLOT_CAP);
        for (let u = 0; u < shown; u++) {
          const l = shelf.localUnitPos(i, u, shown);
          const wx = shelf.group.position.x + l.x * c + l.z * s;
          const wz = shelf.group.position.z - l.x * s + l.z * c;
          if (!byPid.has(slot.pid)) byPid.set(slot.pid, []);
          byPid.get(slot.pid).push({ x: wx, y: l.y, z: wz, rotY: rotY + (l.rotY || 0), scale: product.size || 1 });
        }
      }
    }
    this.productRenderer?.sync(byPid);
  }

  // ---------------------------------------------------------------- upgrades
  applyUpgrades(owned) {
    this.shelves.rebuild(owned);
    const expand = owned.has('store_expand');
    if (expand !== this.expanded) {
      this.expanded = expand;
      this.annexGroup.visible = expand;
      this.rightWall.mesh.visible = !expand;
      if (this.rightWall.col) this.rightWall.col.enabled = !expand;
      for (const c of this.annexColliders) c.enabled = expand;
      if (!expand && this.allLights.annex) this.allLights.annex.intensity = 0;
      this.shadowsDirty = true;
      this.setTime(this.timeOfDay);
    }
    const decor = owned.has('decor');
    if (decor !== this.decorOn) {
      this.decorOn = decor;
      this.decorGroup.visible = decor;
      this.shadowsDirty = true;
    }
    this.inventory.storageCap = owned.has('storage_expand') ? CONFIG.STORAGE_CAP_EXPANDED : CONFIG.STORAGE_CAP;
  }

  // ---------------------------------------------------------------- doors
  setDoor(open) {
    const next = !!open;
    if (next === this.doorOpen) return;
    this.doorOpen = next;
    this.openSignMat.map = openSignTexture(next);
    this.openSignMat.needsUpdate = true;
    this.bus.emit('door:changed', this.doorOpen);
  }

  toggleDoor() {
    this.setDoor(!this.doorOpen);
    return this.doorOpen;
  }

  setBackDoor(open) {
    const next = !!open;
    if (next === this.backDoorOpen) return;
    this.backDoorOpen = next;
    this.bus.emit('bdoor:changed', this.backDoorOpen);
  }

  toggleBackDoor() {
    this.setBackDoor(!this.backDoorOpen);
    return this.backDoorOpen;
  }

  // ---------------------------------------------------------------- delivery boxes
  addDeliveryBox(delivery) {
    const idx = this.deliveryBoxes.length;
    const slot = DELIVERY_SLOTS[idx % DELIVERY_SLOTS.length];
    const layer = Math.floor(idx / DELIVERY_SLOTS.length);
    const mat = new THREE.MeshStandardMaterial({ color: delivery.color || '#c9a26c', roughness: 0.85 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.44, 0.46), mat);
    mesh.position.set(slot[0], 0.33 + layer * 0.45, slot[1]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    const labelMat = new THREE.MeshBasicMaterial({ map: textTexture(`dbox:${delivery.supplierId}`, delivery.name, { w: 256, h: 96, bg: delivery.color || '#c9a26c', fg: '#ffffff', size: 26, sub: `${delivery.items.length} صنف` }) });
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.26), labelMat);
    label.position.set(0, 0.02, 0.236);
    mesh.add(label);
    const box = { ...delivery, mesh, item: null };
    box.item = {
      id: `delivery:${delivery.key}`, kind: 'delivery', mesh, maxDist: 2.5,
      label: () => `فتح صندوق ${delivery.name} (${delivery.items.length} صنف)`,
      interact: () => this.handlers.delivery?.(box),
      enabled: () => true
    };
    mesh.userData.interactable = box.item;
    this.addInteractable(box.item);
    this.deliveryBoxes.push(box);
    this.shadowsDirty = true;
    return box;
  }

  removeDeliveryBox(box) {
    this.removeInteractable(box.item);
    this.scene.remove(box.mesh);
    box.mesh.geometry.dispose();
    box.mesh.material.dispose();
    const i = this.deliveryBoxes.indexOf(box);
    if (i >= 0) this.deliveryBoxes.splice(i, 1);
    this.deliveryBoxes.forEach((b, idx) => {
      const slot = DELIVERY_SLOTS[idx % DELIVERY_SLOTS.length];
      const layer = Math.floor(idx / DELIVERY_SLOTS.length);
      b.mesh.position.set(slot[0], 0.33 + layer * 0.45, slot[1]);
    });
    this.shadowsDirty = true;
  }

  clearDeliveryBoxes() {
    for (const b of [...this.deliveryBoxes]) this.removeDeliveryBox(b);
  }

  getDeliverySnapshot() {
    return this.deliveryBoxes.map((b) => ({ key: b.key, supplierId: b.supplierId, name: b.name, color: b.color, items: b.items }));
  }

  // ---------------------------------------------------------------- time / quality
  setTime(hour) {
    this.timeOfDay = hour;
    const { sun, hemi, back, annex, street, street2 } = this.allLights;
    const sunAngle = Math.PI * ((hour - 6.5) / 13);
    const elev = Math.max(0, Math.sin(sunAngle));
    const dayFactor = Math.min(1, Math.max(0, elev * 2.2));

    sun.position.set(Math.cos(sunAngle) * 32, Math.max(3, elev * 36), 22);
    sun.intensity = 1.65 * Math.min(1, elev * 2.5);
    sun.color.setRGB(1, 0.72 + 0.24 * dayFactor, 0.5 + 0.4 * dayFactor);
    hemi.intensity = 0.08 + 0.96 * dayFactor;

    const sky = this._sky;
    if (elev > 0.4) sky.copy(this._skyDay);
    else if (elev > 0) sky.copy(this._skySunset).lerp(this._skyDay, elev / 0.4);
    else {
      const dusk = Math.min(1, Math.max(0, (hour - 19.5) / 1.5));
      sky.copy(this._skySunset).lerp(this._skyNight, dusk);
    }
    this.scene.background = sky;
    this._fog.color.copy(sky);
    this.engine.setFog(this._fog);

    const night = 1 - dayFactor;
    this._nightFactor = night;
    const q = QUALITY_PRESETS[this.engine.quality] || QUALITY_PRESETS.medium;
    if (q.pointLights === 0) hemi.intensity = 0.16 + 0.8 * dayFactor + night * 0.42;
    const activeStore = Math.min(this.storeLights.length, q.pointLights);
    for (let i = 0; i < this.storeLights.length; i++) {
      this.storeLights[i].intensity = i < activeStore ? 3 + night * 32 : 0;
    }
    back.intensity = q.pointLights > 0 ? 11 : 0;
    if (annex) annex.intensity = this.expanded && q.pointLights > 0 ? 3 + night * 24 : 0;
    if (street) street.intensity = q.pointLights > 0 ? night * 26 : 0;
    if (street2) street2.intensity = q.pointLights > 0 ? night * 26 : 0;
    for (const w of this.windows) {
      if (w.material.emissiveIntensity !== undefined) w.material.emissiveIntensity = 0.12 + night * 1.0;
    }
    // Signs pick up a soft glow after dark (emissiveMap = same canvas texture, no extra draw calls)
    for (const m of this.signMats.values()) {
      if (!m.emissiveMap) {
        m.emissiveMap = m.map;
        m.emissive.setHex(0xffffff);
        m.needsUpdate = true;
      }
      m.emissiveIntensity = 0.0 + night * 0.5;
    }
    this.shadowsDirty = true;
  }

  applyQuality(qualityName, shadowsEnabled) {
    const q = QUALITY_PRESETS[qualityName] || QUALITY_PRESETS.medium;
    const sun = this.allLights.sun;
    sun.castShadow = !!shadowsEnabled;
    if (shadowsEnabled) {
      const size = q.shadowSize;
      if (sun.shadow.mapSize.x !== size) {
        sun.shadow.mapSize.set(size, size);
        if (sun.shadow.map) {
          sun.shadow.map.dispose();
          sun.shadow.map = null;
        }
      }
    }
    this.shadowsDirty = true;
    this.setTime(this.timeOfDay);
  }

  // ---------------------------------------------------------------- per-frame
  update(dt) {
    let moved = false;
    const target = this.doorOpen ? 1.38 : 0;
    if (Math.abs(this.doorAngle - target) > 0.001) {
      const diff = target - this.doorAngle;
      this.doorAngle += Math.sign(diff) * Math.min(Math.abs(diff), 4.6 * dt);
      moved = true;
    }
    this.doorLeft.rotation.y = this.doorAngle;
    this.doorRight.rotation.y = -this.doorAngle;
    const doorBlocked = this.doorAngle < 0.32;
    if (this.doorCollider) this.doorCollider.enabled = doorBlocked;

    const bTarget = this.backDoorOpen ? 1.35 : 0;
    if (Math.abs(this.backDoorAngle - bTarget) > 0.001) {
      const diff = bTarget - this.backDoorAngle;
      this.backDoorAngle += Math.sign(diff) * Math.min(Math.abs(diff), 4.2 * dt);
      moved = true;
    }
    this.backDoorGroup.rotation.y = this.backDoorAngle;
    if (this.backDoorCollider) this.backDoorCollider.enabled = this.backDoorAngle < 0.3;

    // Traffic: two cars looping along the road
    for (const car of this.traffic) {
      car.t += dt * car.speed;
      const span = 60;
      const p = ((car.t % span) + span) % span;
      const x = car.dir < 0 ? 30 - p : -30 + p;
      car.mesh.position.x = x;
    }
    if (moved) this.shadowsDirty = true;
  }
}
