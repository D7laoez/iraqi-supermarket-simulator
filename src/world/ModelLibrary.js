import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Loads the local CC0 Kenney model assets (built by scripts/build-models.mjs):
//  - assets/models/models.bin + models.json : merged food (24) and car (6) geometries
//  - assets/models/food-colormap.png / car-colormap.png : palette textures (NearestFilter)
//  - assets/models/characters/*.glb : rigged + animated mini characters
// Everything is local; nothing is fetched from the internet at runtime.
const assetBase = () => `${import.meta.env.BASE_URL}assets/models/`;

export const ModelLibrary = {
  ready: false,
  failed: false,
  models: new Map(),
  foodMat: null,
  carMat: null,
  chars: new Map(),
  charNames: [],

  async load(onProgress) {
    const base = assetBase();
    const manifest = await (await fetch(`${base}models.json`)).json();
    const bin = await (await fetch(`${base}models.bin`)).arrayBuffer();
    const texLoader = new THREE.TextureLoader();
    const [foodTex, carTex] = await Promise.all([
      texLoader.loadAsync(`${base}food-colormap.png`),
      texLoader.loadAsync(`${base}car-colormap.png`)
    ]);
    for (const t of [foodTex, carTex]) {
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
    }
    this.foodMat = new THREE.MeshStandardMaterial({ map: foodTex, roughness: 0.72, metalness: 0.0 });
    this.carMat = new THREE.MeshStandardMaterial({ map: carTex, roughness: 0.42, metalness: 0.3 });

    for (const [key, m] of Object.entries(manifest.models || {})) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, m.pos, m.v * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bin, m.nrm, m.v * 3), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, m.uv, m.v * 2), 2));
      const idx = m.idxType === 'u32' ? new Uint32Array(bin, m.idx, m.i) : new Uint16Array(bin, m.idx, m.i);
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingBox();
      g.computeBoundingSphere();
      this.models.set(key, { geometry: g, size: m.size });
    }

    const names = manifest.characters || [];
    this.charNames = names;
    let done = 1;
    const total = 1 + names.length;
    const tick = () => onProgress && onProgress(Math.min(1, done++ / total));
    tick();
    const loader = new GLTFLoader();
    await Promise.all(names.map(async (name) => {
      const gltf = await loader.loadAsync(`${base}characters/${name}.glb`);
      gltf.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const h = Math.max(0.001, box.max.y - box.min.y);
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.frustumCulled = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const mt of mats) {
          if (mt.map) {
            mt.map.magFilter = THREE.NearestFilter;
            mt.map.minFilter = THREE.NearestFilter;
            mt.map.generateMipmaps = false;
            mt.map.needsUpdate = true;
          }
          if ('metalness' in mt) mt.metalness = 0;
          if ('roughness' in mt) mt.roughness = 0.85;
        }
      });
      this.chars.set(name, {
        scene: gltf.scene,
        animations: gltf.animations,
        height: h,
        normScale: 1.72 / h
      });
      tick();
    }));
    this.ready = true;
  },

  food(name) {
    return name ? this.models.get(`food/${name}`) || null : null;
  },

  car(name) {
    return name ? this.models.get(`car/${name}`) || null : null;
  },

  character(name) {
    return this.chars.get(name) || null;
  }
};
