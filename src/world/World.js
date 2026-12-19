import * as THREE from 'three';
import { CONFIG, QUALITY_PRESETS } from '../core/config.js';
import { PRODUCTS, PRODUCT_MAP } from '../data/products.js';
import { Colliders } from './colliders.js';
import {
  floorTexture, backroomFloorTexture, wallTexture, brickTexture, asphaltTexture,
  sidewalkTexture, textTexture, binLabelTexture, posterTexture
} from './textures.js';
import { ShelfManager } from '../inventory/ShelfManager.js';

const STORE = { minX: -9, maxX: 9, minZ: -12, maxZ: 0, h: 3.4 };
const BACK = { minX: -4, maxX: 4, minZ: -18, maxZ: -12, h: 3.0 };
const ANNEX = { minX: 9, maxX: 13.4, minZ: -12, maxZ: -2, h: 3.4 };
const DELIVERY_SLOTS = [
  [1.05, -14.55], [0.35, -14.55], [1.75, -14.55],
  [1.05, -15.85], [0.35, -15.85], [1.75, -15.85]
];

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
    this.storageBins = new Map(); // pid -> { mesh, labelItem }
    this.deliveryBoxes = []; // { key, supplierId, name, color, items, mesh, item }
    this.mats = this._createMaterials();
    this.signMats = new Map();
    this.shelves = new ShelfManager(this);
    this.annexColliders = [];
    this.timeOfDay = 10;
    this.doorOpen = true;
    this.doorAngle = Math.PI / 2 * 0.94;
    this.expanded = false;
    this.decorOn = false;
    this.storeLights = [];
    this.allLights = {};

    this._buildGround();
    this._buildStoreShell();
    this._buildBackroom();
    this._buildExteriorFacade();
    this._buildCounter();
    this._buildBackroomFurniture();
    this._buildBins();
    this._buildAnnex();
    this._buildDecor();
    this._buildLights();
    this._buildInteractables();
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
      ceiling: std({ color: 0xf5f2ea, roughness: 0.95, emissive: 0x4a4740, emissiveIntensity: 0.45 }),
      shelfMetal: std({ color: 0xb9c2cb, metalness: 0.18, roughness: 0.55 }),
      shelfBoard: std({ color: 0xd9d4ca, roughness: 0.8 }),
      fridgeBody: std({ color: 0xf2f5f7, metalness: 0.12, roughness: 0.38 }),
      fridgeShelf: std({ color: 0xc9d3da, metalness: 0.15, roughness: 0.45 }),
      darkMetal: std({ color: 0x4a515a, metalness: 0.3, roughness: 0.55 }),
      glass: std({ color: 0xbfe6ff, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.1, depthWrite: false }),
      hit: new THREE.MeshBasicMaterial({ visible: false }),
      wood: std({ color: 0x9c6f45, roughness: 0.82 }),
      counterTop: std({ color: 0xe9e4da, roughness: 0.35 }),
      cardbox: std({ color: 0xc9a26c, roughness: 0.9 }),
      cardboardDark: std({ color: 0xa88450, roughness: 0.9 }),
      asphalt: std({ map: asphaltTexture(), roughness: 0.95 }),
      sidewalk: std({ map: sidewalkTexture(), roughness: 0.9 }),
      roadLine: std({ color: 0xf2efe6, roughness: 0.8 }),
      roof: std({ color: 0x6c7076, roughness: 0.9 }),
      plantPot: std({ color: 0x8d5a3c, roughness: 0.85 }),
      leaf: std({ color: 0x2f7d3a, roughness: 0.8 }),
      rug: std({ color: 0x7a1f1f, roughness: 0.95 }),
      screen: new THREE.MeshBasicMaterial({ color: 0x0b1420 }),
      lightPanel: new THREE.MeshBasicMaterial({ color: 0xfff8e6 }),
      warmPanel: new THREE.MeshBasicMaterial({ color: 0xffe2b0 }),
      lampGlow: new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
    };
  }

  signMaterial(key, text, opts) {
    if (!this.signMats.has(key)) {
      const map = textTexture(key, text, opts);
      this.signMats.set(key, new THREE.MeshStandardMaterial({ map, roughness: 0.65 }));
    }
    return this.signMats.get(key);
  }

  // ---------------------------------------------------------------- helpers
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

  // Wall from (x1,z1) to (x2,z2); axis aligned. Adds visual mesh and collider.
  _wall(x1, z1, x2, z2, h, mat, opts = {}) {
    const t = opts.thickness ?? 0.2;
    const alongX = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
    const w = alongX ? Math.abs(x2 - x1) : t;
    const d = alongX ? t : Math.abs(z2 - z1);
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const mesh = this._box(w, h, d, mat, cx, h / 2, cz, opts.parent || this.scene, { receive: true, cast: opts.cast !== false });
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

  // ---------------------------------------------------------------- ground
  _buildGround() {
    // Store floor (ceramic tiles)
    this._plane(STORE.maxX - STORE.minX, STORE.maxZ - STORE.minZ, this.mats.floor, 0, 0, -6);
    // Outside sidewalk + asphalt
    const sidewalkMat = this.mats.sidewalk.clone();
    sidewalkMat.map = sidewalkTexture();
    this._plane(44, 3.2, sidewalkMat, 0, 0.005, 1.6);
    this._plane(60, 22, this.mats.asphalt, 0, 0.001, 14.2);
    // Curb
    this._box(44, 0.14, 0.22, this.mats.counterTop, 0, 0.07, 3.25, this.scene, { cast: false });
    // Road dashes
    for (let i = -5; i <= 5; i++) {
      this._box(1.6, 0.012, 0.16, this.mats.roadLine, i * 3.4, 0.02, 9.0, this.scene, { cast: false });
    }
    // World bounds
    this.colliders.add(-20, -19, -20, 24, 'bound');
    this.colliders.add(19, 20, -20, 24, 'bound');
    this.colliders.add(-20, 20, 22, 23, 'bound');
  }

  // ---------------------------------------------------------------- store shell
  _buildStoreShell() {
    const m = this.mats.wall;
    const H = STORE.h;
    // Front wall with door opening x in [-0.95, 0.95]
    this._wall(-9.1, 0, -0.95, 0, H, m, { tag: 'front' });
    this._wall(0.95, 0, 9.1, 0, H, m, { tag: 'front' });
    this._box(1.9, H - 2.35, 0.2, m, 0, 2.35 + (H - 2.35) / 2, 0, this.scene); // header above door
    // Left wall
    this._wall(-9, 0, -9, -12, H, m, { tag: 'left' });
    // Back wall (shared with backroom) with doorway x in [-1, 1]
    this._wall(-9.1, -12, -1, -12, H, m, { tag: 'back' });
    this._wall(1, -12, 9.1, -12, H, m, { tag: 'back' });
    this._box(2.0, H - 2.35, 0.2, m, 0, 2.35 + (H - 2.35) / 2, -11.95, this.scene);
    // Right wall: full wall while not expanded (hidden when annex opens)
    const rw = this._wall(9, 0, 9, -12, H, m, { tag: 'rwall' });
    this.rightWall = rw;
    // Store ceiling
    this._plane(18.4, 12.4, this.mats.ceiling, 0, H, -6).rotation.x = Math.PI / 2;
    // Roof slab
    this._box(19.6, 0.25, 13.0, this.mats.roof, 0.9, H + 0.55, -5.9, this.scene, { cast: true });
    // Ceiling light panels (emissive rectangles)
    const lp = [[-5.5, -3.2], [5.0, -3.2], [-5.5, -8.5], [5.0, -8.5], [0, -5.8], [0, -10.4]];
    this.lightPanels = lp.map(([x, z]) => this._box(1.5, 0.04, 0.32, this.mats.lightPanel, x, H - 0.03, z, this.scene, { cast: false, receive: false }));
  }

  _buildBackroom() {
    const m = this.mats.wall;
    const H = BACK.h;
    this._plane(BACK.maxX - BACK.minX, BACK.maxZ - BACK.minZ, this.mats.backFloor, 0, 0.004, -15);
    // Left, right, back walls
    this._wall(-4, -12, -4, -18, H, m, { tag: 'bwall' });
    this._wall(4, -12, 4, -18, H, m, { tag: 'bwall' });
    this._wall(-4, -18, 4, -18, H, m, { tag: 'bwall' });
    // Front wall segments around the doorway (interior side painted)
    this._wall(-4, -12, -1, -12, H, m, { tag: 'bwall', thickness: 0.24 });
    this._wall(1, -12, 4, -12, H, m, { tag: 'bwall', thickness: 0.24 });
    this._plane(8.2, 6.2, this.mats.ceiling, 0, H, -15).rotation.x = Math.PI / 2;
    this._box(8.6, 0.2, 6.6, this.mats.roof, 0, H + 0.3, -15, this.scene, { cast: true });
    // backroom light panel
    this._box(1.2, 0.04, 0.3, this.mats.lightPanel, 0, H - 0.03, -15, this.scene, { cast: false, receive: false });
    // Storage racks (visual frames)
    const rackMat = this.mats.shelfMetal;
    // back rack: 3 boards
    for (const y of [0.28, 0.93, 1.58]) this._box(7.8, 0.04, 0.65, rackMat, 0, y, -17.62);
    for (const x of [-3.85, -1.3, 1.3, 3.85]) this._box(0.06, 1.85, 0.06, rackMat, x, 0.925, -17.3);
    this._box(7.8, 0.06, 0.06, rackMat, 0, 1.82, -17.3);
    // right rack: 3 boards along z
    for (const y of [0.28, 0.93, 1.58]) this._box(0.65, 0.04, 3.2, rackMat, 3.68, y, -15.5);
    for (const z of [-13.92, -15.5, -17.08]) this._box(0.06, 1.85, 0.06, rackMat, 3.4, 0.925, z);
    // Rack colliders
    this.colliders.add(-3.95, 3.95, -18, -17.26, 'rack');
    this.colliders.add(3.32, 4.02, -17.1, -13.9, 'rack');
    // Receiving pallets
    this._box(1.5, 0.1, 0.9, this.mats.wood, 1.05, 0.05, -14.55, this.scene, { cast: false });
    this._box(1.5, 0.1, 0.9, this.mats.wood, 1.05, 0.05, -15.85, this.scene, { cast: false });
    // Receiving area floor sign
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.42), this.signMaterial('recv', 'منطقة استلام الطلبات', { w: 384, h: 80, bg: '#1f3d2b', fg: '#ffe9a8', size: 34 }));
    sign.rotation.x = -Math.PI / 2;
    sign.position.set(1.05, 0.012, -13.55);
    sign.rotation.z = Math.PI;
    this.scene.add(sign);
  }

  _buildExteriorFacade() {
    const H = 4.1;
    const facadeMat = this.mats.wallOuter;
    // Facade panels (front side of store, around the door)
    this._box(8.2, H, 0.22, facadeMat, -5.05, H / 2, 0.11, this.scene, { rotY: 0 });
    this._box(8.2, H, 0.22, facadeMat, 5.05, H / 2, 0.11, this.scene);
    this._box(1.95, H - 2.4, 0.22, facadeMat, 0, 2.4 + (H - 2.4) / 2, 0.11, this.scene);
    // Side facade on left
    this._box(0.2, H, 12.2, facadeMat, -9.1, H / 2, -6, this.scene);
    // Store sign
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 1.15), this.signMaterial('storesign', 'سوبرماركت الرافدين', { w: 768, h: 128, bg: '#0e3b2e', fg: '#ffd97a', size: 72, sub: 'IRAQI SUPERMARKET — بغداد' }));
    sign.position.set(0, 3.35, 0.24);
    this.scene.add(sign);
    // Windows (glazed look)
    const winMat = new THREE.MeshStandardMaterial({ color: 0x8ec5e8, roughness: 0.1, metalness: 0.4, emissive: 0x223344, emissiveIntensity: 0.2 });
    this.windows = [
      this._box(3.4, 1.7, 0.06, winMat, -5.2, 1.75, 0.25, this.scene, { cast: false }),
      this._box(3.4, 1.7, 0.06, winMat, 5.2, 1.75, 0.25, this.scene, { cast: false })
    ];
    // Door frame
    const frameMat = this.mats.darkMetal;
    this._box(0.12, 2.45, 0.28, frameMat, -0.98, 1.225, 0.02, this.scene);
    this._box(0.12, 2.45, 0.28, frameMat, 0.98, 1.225, 0.02, this.scene);
    this._box(2.08, 0.12, 0.28, frameMat, 0, 2.42, 0.02, this.scene);
    // Glass door panel with hinge at x = -0.92
    this.doorGroup = new THREE.Group();
    this.doorGroup.position.set(-0.92, 0, 0.02);
    this.scene.add(this.doorGroup);
    const panelGeo = new THREE.BoxGeometry(0.9, 2.3, 0.05);
    const panelMat = new THREE.MeshStandardMaterial({ color: 0xbfe0f0, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.45 });
    const panel = new THREE.Mesh(panelGeo, panelMat);
    panel.position.set(0.45, 1.17, 0);
    panel.castShadow = true;
    this.doorGroup.add(panel);
    // door handle + decal
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.1), frameMat);
    handle.position.set(0.84, 1.15, 0);
    this.doorGroup.add(handle);
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.34), this.signMaterial('doorsign', 'افتح', { w: 192, h: 96, bg: '#0e3b2e', fg: '#ffd97a', size: 42 }));
    decal.position.set(0.42, 1.62, 0.03);
    this.doorGroup.add(decal);
    this.doorCollider = this.colliders.add(-0.95, 0.95, -0.08, 0.12, 'door');
    // Exterior props: planters + bollards + trash bin
    const potMat = this.mats.plantPot, leafMat = this.mats.leaf;
    for (const x of [-5.4, 5.4]) {
      this._box(1.2, 0.55, 0.6, potMat, x, 0.275, 2.2);
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), leafMat);
      bush.position.set(x, 0.85, 2.2);
      bush.castShadow = true;
      this.scene.add(bush);
      this.colliders.add(x - 0.6, x + 0.6, 1.9, 2.5, 'prop');
    }
    for (const x of [-1.9, 1.9]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.85, 10), this.mats.darkMetal);
      b.position.set(x, 0.425, 1.55);
      b.castShadow = true;
      this.scene.add(b);
      this.colliders.add(x - 0.12, x + 0.12, 1.43, 1.67, 'prop');
    }
    this._box(0.45, 0.85, 0.45, this.mats.darkMetal, -3.2, 0.425, 1.75);
    this.colliders.add(-3.45, -2.95, 1.5, 2.0, 'prop');
    // Street lamp
    this._box(0.12, 5.2, 0.12, this.mats.darkMetal, -8.6, 2.6, 4.2);
    this._box(1.2, 0.08, 0.12, this.mats.darkMetal, -8.05, 5.15, 4.2);
    this._box(0.34, 0.1, 0.2, this.mats.lampGlow, -7.55, 5.05, 4.2, this.scene, { cast: false });
  }

  _buildCounter() {
    // Cashier counter x 2.35..4.85, z -2.45..-1.55
    this._box(2.5, 1.0, 0.9, this.mats.wood, 3.6, 0.5, -2.0);
    this._box(2.6, 0.06, 0.98, this.mats.counterTop, 3.6, 1.03, -2.0);
    this.colliders.add(2.35, 4.85, -2.45, -1.55, 'counter');
    // Front panel sign facing customers (+Z)
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.19), this.signMaterial('counterSign', '☺ أهلاً وسهلاً بكم', { w: 384, h: 48, bg: '#0e3b2e', fg: '#ffd97a', size: 26 }));
    panel.position.set(3.6, 0.78, -1.54);
    this.scene.add(panel);
    // Register base
    this._box(0.46, 0.1, 0.36, this.mats.darkMetal, 3.6, 1.11, -2.1);
    // Cashier screen (tilted towards the player behind the counter, -Z side)
    this._box(0.42, 0.28, 0.04, this.mats.darkMetal, 3.6, 1.3, -2.17, this.scene, { rotX: 0.35 });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.22), new THREE.MeshBasicMaterial({ map: textTexture('regscreen', 'الكاشير', { w: 192, h: 96, bg: '#0c2a1f', fg: '#4dffa6', size: 42 }) }));
    scr.position.set(3.6, 1.3, -2.19);
    scr.rotation.x = 0.35;
    scr.rotation.y = Math.PI;
    this.scene.add(scr);
    // Customer-facing display
    this._box(0.36, 0.2, 0.03, this.mats.darkMetal, 3.6, 1.28, -1.86);
    const cdisp = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.16), new THREE.MeshBasicMaterial({ map: textTexture('custdisp', 'أهلاً بكم', { w: 192, h: 96, bg: '#0c2a1f', fg: '#ffe082', size: 36 }) }));
    cdisp.position.set(3.6, 1.28, -1.84);
    this.scene.add(cdisp);
    // Barcode scanner
    this._box(0.16, 0.06, 0.12, this.mats.fridgeBody, 3.95, 1.09, -2.05);
  }

  _buildBackroomFurniture() {
    // Suppliers / orders PC on a small desk at (-2.4, -13.05)
    this._box(1.2, 0.06, 0.6, this.mats.wood, -2.4, 0.75, -13.05);
    this._box(0.06, 0.75, 0.06, this.mats.darkMetal, -2.92, 0.375, -13.28);
    this._box(0.06, 0.75, 0.06, this.mats.darkMetal, -1.88, 0.375, -13.28);
    this._box(0.06, 0.75, 0.06, this.mats.darkMetal, -2.92, 0.375, -12.82);
    this._box(0.06, 0.75, 0.06, this.mats.darkMetal, -1.88, 0.375, -12.82);
    this._box(0.52, 0.36, 0.04, this.mats.darkMetal, -2.4, 1.05, -13.3);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.3), new THREE.MeshBasicMaterial({ map: textTexture('pcscreen', 'المجهزون', { w: 192, h: 128, bg: '#101c2c', fg: '#6fd3ff', size: 40, sub: 'اضغط E للطلب' }) }));
    scr.position.set(-2.4, 1.05, -13.275);
    this.scene.add(scr);
    this._box(0.5, 0.03, 0.18, this.mats.fridgeShelf, -2.4, 0.79, -12.78);
    this.colliders.add(-3.0, -1.8, -13.35, -12.75, 'prop');
  }

  _buildBins() {
    // 40 storage bins: 28 on the back rack (14 x 2 tiers), 12 on the right rack (6 x 2 tiers)
    const binMat = this.mats.cardbox;
    const geo = new THREE.BoxGeometry(0.42, 0.5, 0.36);
    const labelGeo = new THREE.PlaneGeometry(0.38, 0.19);
    PRODUCTS.forEach((p, i) => {
      let x, z, y, rotY;
      if (i < 28) {
        const tier = Math.floor(i / 14);
        const col = i % 14;
        x = -3.25 + col * 0.5;
        z = -17.62;
        y = 0.3 + tier * 0.65 + 0.25;
        rotY = 0; // faces +Z
      } else {
        const j = i - 28;
        const tier = Math.floor(j / 6);
        const col = j % 6;
        x = 3.62;
        z = -16.7 + col * 0.5;
        y = 0.3 + tier * 0.65 + 0.25;
        rotY = -Math.PI / 2; // faces -X
      }
      const mesh = new THREE.Mesh(geo, binMat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      const labelMat = new THREE.MeshBasicMaterial({ map: binLabelTexture(p.id) });
      const label = new THREE.Mesh(labelGeo, labelMat);
      label.position.set(0, 0.03, 0.183);
      mesh.add(label);
      const item = {
        id: `bin:${p.id}`,
        kind: 'bin',
        mesh,
        pid: p.id,
        maxDist: 2.5,
        label: () => (this.handlers.binLabel ? this.handlers.binLabel(p.id) : p.name),
        interact: () => this.handlers.bin?.(p.id),
        enabled: () => true
      };
      mesh.userData.interactable = item;
      this.storageBins.set(p.id, { mesh, item });
      this.addInteractable(item);
    });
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
    // floor + ceiling
    const floorMat = this.mats.floor.clone();
    floorMat.map = floorTexture().clone();
    floorMat.map.repeat.set(3, 5);
    floorMat.map.needsUpdate = true;
    this._plane(w, d, floorMat, cx, 0.003, cz, g);
    this._plane(w, d, this.mats.ceiling, cx, h, cz, g).rotation.x = Math.PI / 2;
    // walls
    const wallDefs = [
      [minX, minZ, maxX, minZ, 'annex'], // back z=-12
      [minX, maxZ, maxX, maxZ, 'annex'], // front z=-2
      [maxX, minZ, maxX, maxZ, 'annex'], // right x=13.4
      [minX, maxZ, minX, 0, 'annex'], // closing segment of right store wall z -2..0
      [minX, minZ, minX, -11.0, 'annex'] // small segment x=9, z -12..-11
    ];
    for (const [x1, z1, x2, z2] of wallDefs) {
      const r = this._wall(x1, z1, x2, z2, h, this.mats.wall, { parent: g, collider: false });
      const alongX = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
      const halfW = alongX ? Math.abs(x2 - x1) / 2 : 0.1;
      const halfD = alongX ? 0.1 : Math.abs(z2 - z1) / 2;
      const col = this.colliders.add(r.mesh.position.x - halfW, r.mesh.position.x + halfW, r.mesh.position.z - halfD, r.mesh.position.z + halfD, 'annex');
      col.enabled = false;
      this.annexColliders.push(col);
    }
    // roof
    this._box(w + 0.6, 0.25, d + 0.6, this.mats.roof, cx, h + 0.55, cz, g);
    // light panel
    this._box(1.5, 0.04, 0.32, this.mats.lightPanel, cx, h - 0.03, cz, g, { cast: false, receive: false });
  }

  _buildDecor() {
    const g = new THREE.Group();
    g.visible = false;
    this.scene.add(g);
    this.decorGroup = g;
    // Potted plants
    for (const [x, z] of [[-8.35, -1.0], [8.35, -1.0], [1.6, -11.35], [8.3, -11.3]]) {
      this._box(0.45, 0.5, 0.45, this.mats.plantPot, x, 0.25, z, g);
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 1), this.mats.leaf);
      bush.position.set(x, 0.82, z);
      bush.castShadow = true;
      g.add(bush);
    }
    // Posters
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
    // Entrance rug
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), this.mats.rug);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.012, -1.3);
    g.add(rug);
    // Warm ceiling strips
    for (const [x, z] of [[-3.0, -6.5], [3.0, -6.5]]) {
      this._box(2.2, 0.04, 0.14, this.mats.warmPanel, x, STORE.h - 0.06, z, g, { cast: false, receive: false });
    }
    // Floor lamps in corners (visual only)
  }

  _buildLights() {
    const hemi = new THREE.HemisphereLight(0xdfefff, 0x8f867a, 0.8);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -18;
    sun.shadow.camera.right = 18;
    sun.shadow.camera.top = 18;
    sun.shadow.camera.bottom = -22;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 80;
    sun.shadow.bias = -0.0007;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);
    this.scene.add(sun.target);
    sun.target.position.set(0, 0, -6);
    this.allLights.sun = sun;
    this.allLights.hemi = hemi;

    // Interior store lights
    const positions = [[-4.6, -3.4], [4.6, -3.4], [-4.6, -8.6], [4.6, -8.6]];
    for (const [x, z] of positions) {
      const l = new THREE.PointLight(0xfff1d8, 0, 13, 1.8);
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
    const street = new THREE.PointLight(0xffd9a0, 0, 22, 1.5);
    street.position.set(-7.5, 4.8, 4.4);
    this.scene.add(street);
    this.allLights.street = street;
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

    // Door hit box (double sided, near the doorway)
    const doorHit = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.4, 0.5), this.mats.hit);
    doorHit.position.set(0, 1.2, 0.05);
    this.scene.add(doorHit);
    doorHit.userData.interactable = this.addInteractable({
      id: 'door', kind: 'door', mesh: doorHit, maxDist: 2.5,
      label: () => (this.doorOpen ? 'إغلاق باب المتجر' : 'فتح باب المتجر'),
      interact: () => this.handlers.door?.(),
      enabled: () => true
    });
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
    this.bus.emit('shelves:changed');
  }

  // Rebuild instanced product visuals from all shelf slot state.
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
    // Annex / store area
    const expand = owned.has('store_expand');
    if (expand !== this.expanded) {
      this.expanded = expand;
      this.annexGroup.visible = expand;
      this.rightWall.mesh.visible = !expand;
      if (this.rightWall.col) this.rightWall.col.enabled = !expand;
      for (const c of this.annexColliders) c.enabled = expand;
      if (!expand && this.allLights.annex) this.allLights.annex.intensity = 0;
    }
    // Decor
    const decor = owned.has('decor');
    if (decor !== this.decorOn) {
      this.decorOn = decor;
      this.decorGroup.visible = decor;
    }
    // Storage capacity
    this.inventory.storageCap = owned.has('storage_expand') ? CONFIG.STORAGE_CAP_EXPANDED : CONFIG.STORAGE_CAP;
  }

  // ---------------------------------------------------------------- door
  setDoor(open) {
    this.doorOpen = !!open;
    this.bus.emit('door:changed', this.doorOpen);
  }

  toggleDoor() {
    this.setDoor(!this.doorOpen);
    return this.doorOpen;
  }

  // ---------------------------------------------------------------- delivery boxes
  addDeliveryBox(delivery) {
    // delivery: { key, supplierId, name, color, items: [{pid, qty}] }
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
    return box;
  }

  removeDeliveryBox(box) {
    this.removeInteractable(box.item);
    this.scene.remove(box.mesh);
    box.mesh.geometry.dispose();
    box.mesh.material.dispose();
    const i = this.deliveryBoxes.indexOf(box);
    if (i >= 0) this.deliveryBoxes.splice(i, 1);
    // Re-layout remaining boxes
    this.deliveryBoxes.forEach((b, idx) => {
      const slot = DELIVERY_SLOTS[idx % DELIVERY_SLOTS.length];
      const layer = Math.floor(idx / DELIVERY_SLOTS.length);
      b.mesh.position.set(slot[0], 0.33 + layer * 0.45, slot[1]);
    });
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
    const { sun, hemi, back, annex, street } = this.allLights;
    const sunAngle = Math.PI * ((hour - 6.5) / 13);
    const elev = Math.max(0, Math.sin(sunAngle));
    const dayFactor = Math.min(1, Math.max(0, elev * 2.2));
    const evening = Math.min(1, Math.max(0, (18.9 - hour) / 1.6)); // 1 = full day

    sun.position.set(Math.cos(sunAngle) * 32, Math.max(3, elev * 36), 16);
    sun.intensity = 1.65 * Math.min(1, elev * 2.5);
    sun.color.setRGB(1, 0.72 + 0.24 * dayFactor, 0.5 + 0.4 * dayFactor);

    hemi.intensity = 0.22 + 0.82 * dayFactor;

    // Sky color: day -> sunset -> night
    const sky = new THREE.Color();
    const dayCol = new THREE.Color(0x7fb8ee);
    const sunsetCol = new THREE.Color(0xe8905a);
    const nightCol = new THREE.Color(0x0c1626);
    if (elev > 0.4) sky.copy(dayCol);
    else if (elev > 0) sky.copy(sunsetCol).lerp(dayCol, elev / 0.4);
    else sky.copy(nightCol);
    if (elev <= 0) {
      // keep some blend from sunset right after sundown
      const dusk = Math.min(1, Math.max(0, (hour - 19.5) / 1.5));
      sky.copy(sunsetCol).lerp(nightCol, dusk);
    }
    this.scene.background = sky;
    this.engine.setFog(new THREE.Fog(sky.getHex(), 34, 90));

    const night = 1 - dayFactor;
    this._nightFactor = night;
    const q = QUALITY_PRESETS[this.engine.quality] || QUALITY_PRESETS.medium;
    // Low quality has no point lights: lift the hemisphere light at night so interiors stay readable
    if (q.pointLights === 0) hemi.intensity = 0.3 + 0.62 * dayFactor + night * 0.5;
    const activeStore = Math.min(this.storeLights.length, q.pointLights);
    for (let i = 0; i < this.storeLights.length; i++) {
      this.storeLights[i].intensity = i < activeStore ? (3 + night * 26) : 0;
    }
    back.intensity = q.pointLights > 0 ? 11 : 0;
    if (annex) annex.intensity = this.expanded && q.pointLights > 0 ? 3 + night * 24 : 0;
    if (street) street.intensity = q.pointLights > 0 ? night * 30 : 0;
    // Window emissive at night
    for (const w of this.windows) {
      if (w.material.emissiveIntensity !== undefined) w.material.emissiveIntensity = 0.15 + night * 0.85;
    }
    // Recompute once at new time
    void evening;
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
    this.setTime(this.timeOfDay);
  }

  // ---------------------------------------------------------------- per-frame
  update(dt) {
    // Door swing animation
    const target = this.doorOpen ? (Math.PI / 2) * 0.94 : 0;
    if (Math.abs(this.doorAngle - target) > 0.001) {
      const speed = 4.5;
      const diff = target - this.doorAngle;
      this.doorAngle += Math.sign(diff) * Math.min(Math.abs(diff), speed * dt);
    }
    this.doorGroup.rotation.y = this.doorAngle;
    // Door collider active when nearly closed
    if (this.doorCollider) this.doorCollider.enabled = this.doorAngle < 0.3;
  }
}
