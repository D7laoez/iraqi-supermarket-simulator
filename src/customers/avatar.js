import * as THREE from 'three';
import { mergeColored, B, C, S, characterMaterial } from '../world/geoUtil.js';

// Low-poly Iraqi townsfolk avatars. Every variant is built ONCE as vertex-coloured
// merged geometry and shared by all customers (5 meshes per person, zero allocations
// at runtime). Parts: core (torso+head+clothes), armL, armR, legL, legR.

const palette = {
  robe: ['#f2efe6', '#e8e2d0', '#cfd8dc', '#90a4ae', '#6d4c41', '#37474f', '#1c3b5a', '#5b2a4a', '#3e5c4b', '#7a6a55'],
  abaya: ['#14171c', '#1b1f2a', '#2a1a24', '#1f2a22', '#33294a', '#0f2630', '#3a2420'],
  scarf: ['#c62828', '#1565c0', '#6a1b9a', '#00897b', '#ef6c00', '#455a64', '#ad1457', '#2e7d32', '#f9a825', '#d7ccc8'],
  skin: ['#d9a066', '#c98a56', '#b97845', '#e0b089', '#a86b3c'],
  hair: ['#1a1410', '#2b1d14', '#3a3a3a', '#4a3520'],
  shoe: ['#1c1c1e', '#3a2a1c', '#2b2f36'],
  trouser: ['#2b2f36', '#3a3f4a', '#4a4136', '#1f2a3a']
};

const pick = (arr, rng) => arr[Math.floor(rng() * arr.length) % arr.length];

export function makeLook(rng = Math.random, forceType = null) {
  const r = rng();
  const type = forceType || (r < 0.16 ? 'kid' : r < 0.56 ? 'woman' : 'man');
  const look = {
    type,
    skin: pick(palette.skin, rng),
    shoe: pick(palette.shoe, rng),
    hair: pick(palette.hair, rng),
    scale: type === 'kid' ? 0.7 : type === 'woman' ? 0.96 : 1.0
  };
  if (type === 'woman') {
    look.robe = pick(palette.abaya, rng);
    look.scarf = pick(palette.scarf, rng);
    look.legs = null;
  } else {
    look.robe = pick(palette.robe, rng);
    look.scarf = null;
    look.legs = type === 'kid' ? look.robe : pick(palette.trouser, rng);
  }
  return look;
}

export function staffLook(role) {
  if (role === 'cashier') {
    return { type: 'man', robe: '#22344d', skin: '#d9a066', shoe: '#1c1c1e', hair: '#1a1410', legs: '#1b2330', scarf: null, cap: null, vest: '#e9eef2', scale: 1.0 };
  }
  return { type: 'man', robe: '#2e6b52', skin: '#c98a56', shoe: '#2b2f36', hair: '#1a1410', legs: '#2b2f36', scarf: null, cap: '#1f4d3a', scale: 1.0 };
}

const variantCache = new Map();

function buildVariant(look) {
  const key = [look.type, look.robe, look.legs, look.scarf, look.skin, look.hair, look.cap, look.vest].join('|');
  if (variantCache.has(key)) return variantCache.get(key);
  const isWoman = look.type === 'woman';

  // ---------------- core: clothes + head + face (+ cap/vest) in character space
  const core = [];
  if (isWoman) {
    core.push({ geo: B(0.46, 0.94, 0.3), color: look.robe, pos: [0, 0.5, 0] });
    core.push({ geo: B(0.43, 0.56, 0.27), color: look.robe, pos: [0, 1.2, 0] });
  } else {
    core.push({ geo: B(0.42, 0.54, 0.26), color: look.robe, pos: [0, 0.58, 0] });
    core.push({ geo: B(0.44, 0.66, 0.25), color: look.robe, pos: [0, 1.14, 0] });
    core.push({ geo: B(0.46, 0.045, 0.27), color: '#7a6a55', pos: [0, 0.86, 0] });
  }
  if (look.vest) {
    core.push({ geo: B(0.45, 0.6, 0.27), color: look.vest, pos: [0, 1.16, 0] });
    core.push({ geo: B(0.03, 0.56, 0.28), color: '#8a97a3', pos: [0, 1.16, 0] });
  }
  core.push({ geo: C(0.05, 0.06, 0.09, 8), color: look.skin, pos: [0, 1.5, 0] });
  core.push({ geo: S(0.125, 12, 10), color: look.skin, pos: [0, 1.63, 0] });
  core.push({ geo: B(0.03, 0.055, 0.04), color: look.skin, pos: [0, 1.62, 0.12] });
  // eyes
  core.push({ geo: B(0.032, 0.022, 0.012), color: '#1a1410', pos: [-0.046, 1.665, 0.113] });
  core.push({ geo: B(0.032, 0.022, 0.012), color: '#1a1410', pos: [0.046, 1.665, 0.113] });
  // brows
  core.push({ geo: B(0.05, 0.014, 0.012), color: look.hair, pos: [-0.046, 1.7, 0.112] });
  core.push({ geo: B(0.05, 0.014, 0.012), color: look.hair, pos: [0.046, 1.7, 0.112] });
  if (isWoman) {
    // hijab: dome + side panels + back panel, face left open
    core.push({ geo: S(0.142, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), color: look.scarf, pos: [0, 1.66, -0.005] });
    core.push({ geo: B(0.055, 0.38, 0.25), color: look.scarf, pos: [-0.118, 1.5, -0.015] });
    core.push({ geo: B(0.055, 0.38, 0.25), color: look.scarf, pos: [0.118, 1.5, -0.015] });
    core.push({ geo: B(0.28, 0.4, 0.1), color: look.scarf, pos: [0, 1.48, -0.11] });
    core.push({ geo: B(0.3, 0.16, 0.27), color: look.scarf, pos: [0, 1.37, -0.01] });
  } else {
    // hair cap + moustache for men
    core.push({ geo: S(0.132, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.52), color: look.hair, pos: [0, 1.645, -0.005] });
    if (look.type !== 'kid') core.push({ geo: B(0.08, 0.02, 0.014), color: look.hair, pos: [0, 1.585, 0.119] });
  }
  if (look.cap) {
    core.push({ geo: C(0.132, 0.14, 0.09, 12), color: look.cap, pos: [0, 1.74, 0] });
    core.push({ geo: B(0.18, 0.02, 0.13), color: look.cap, pos: [0, 1.7, 0.15] });
  }

  // ---------------- arms (pivot at shoulder, extend down to y = -0.56)
  const sleeve = look.robe;
  const armParts = [
    { geo: B(0.1, 0.5, 0.11), color: sleeve, pos: [0, -0.25, 0] },
    { geo: S(0.052, 8, 6), color: look.skin, pos: [0, -0.54, 0] }
  ];
  const armL = mergeColored(armParts.map((p) => ({ ...p, geo: p.geo })));
  // armR needs its own merged copy (geometry objects are consumed by mergeColored)
  const armR = mergeColored([
    { geo: B(0.1, 0.5, 0.11), color: sleeve, pos: [0, -0.25, 0] },
    { geo: S(0.052, 8, 6), color: look.skin, pos: [0, -0.54, 0] }
  ]);

  // ---------------- legs (pivot at hip, extend down to y = -0.74), skipped for abaya
  let legL = null;
  let legR = null;
  if (look.legs) {
    const legParts = (side) => [
      { geo: B(0.145, 0.66, 0.16), color: look.legs, pos: [0, -0.33, 0] },
      { geo: B(0.155, 0.08, 0.25), color: look.shoe, pos: [0, -0.7, 0.04] }
    ];
    legL = mergeColored(legParts(-1));
    legR = mergeColored(legParts(1));
  }

  const variant = { core: mergeColored(core), armL, armR, legL, legR };
  variantCache.set(key, variant);
  return variant;
}

// Create an avatar instance (shares cached geometry, no per-instance allocation).
export function createAvatar(look) {
  const v = buildVariant(look);
  const group = new THREE.Group();
  const scale = look.scale || 1;
  group.scale.setScalar(scale);

  const core = new THREE.Mesh(v.core, characterMaterial);
  core.castShadow = true;
  group.add(core);

  const shoulderY = 1.4;
  const armX = look.type === 'woman' ? 0.26 : 0.275;
  const armL = new THREE.Mesh(v.armL, characterMaterial);
  armL.position.set(-armX, shoulderY, 0);
  armL.castShadow = true;
  group.add(armL);
  const armR = new THREE.Mesh(v.armR, characterMaterial);
  armR.position.set(armX, shoulderY, 0);
  armR.castShadow = true;
  group.add(armR);

  let legL = null;
  let legR = null;
  if (v.legL) {
    legL = new THREE.Mesh(v.legL, characterMaterial);
    legL.position.set(-0.1, 0.74, 0);
    legL.castShadow = true;
    group.add(legL);
    legR = new THREE.Mesh(v.legR, characterMaterial);
    legR.position.set(0.1, 0.74, 0);
    legR.castShadow = true;
    group.add(legR);
  }

  return { group, core, armL, armR, legL, legR, phase: Math.random() * 6, cart: null, basket: null, height: 1.75 * scale };
}

// ---------------- accessories (shared geometries)
let basketGeo = null;
let cartGeo = null;

function getBasketGeo() {
  if (!basketGeo) {
    basketGeo = mergeColored([
      { geo: B(0.3, 0.02, 0.2), color: '#c9a04b', pos: [0, 0.0, 0] },
      { geo: B(0.3, 0.16, 0.02), color: '#c9a04b', pos: [0, 0.08, 0.09] },
      { geo: B(0.3, 0.16, 0.02), color: '#c9a04b', pos: [0, 0.08, -0.09] },
      { geo: B(0.02, 0.16, 0.18), color: '#c9a04b', pos: [-0.14, 0.08, 0] },
      { geo: B(0.02, 0.16, 0.18), color: '#c9a04b', pos: [0.14, 0.08, 0] },
      { geo: B(0.02, 0.2, 0.02), color: '#6d6d6d', pos: [-0.12, 0.26, 0] },
      { geo: B(0.02, 0.2, 0.02), color: '#6d6d6d', pos: [0.12, 0.26, 0] },
      { geo: B(0.26, 0.02, 0.02), color: '#6d6d6d', pos: [0, 0.36, 0] }
    ]);
  }
  return basketGeo;
}

function getCartGeo() {
  if (!cartGeo) {
    cartGeo = mergeColored([
      // basket walls + bottom
      { geo: B(0.52, 0.02, 0.4), color: '#aab4bd', pos: [0, 0.5, 0] },
      { geo: B(0.52, 0.3, 0.025), color: '#c2cbd3', pos: [0, 0.66, 0.19] },
      { geo: B(0.52, 0.3, 0.025), color: '#c2cbd3', pos: [0, 0.66, -0.19] },
      { geo: B(0.025, 0.3, 0.38), color: '#c2cbd3', pos: [-0.25, 0.66, 0] },
      { geo: B(0.025, 0.3, 0.38), color: '#c2cbd3', pos: [0.25, 0.66, 0] },
      // frame legs
      { geo: C(0.018, 0.018, 0.5, 6), color: '#8e979f', pos: [-0.22, 0.26, 0.16] },
      { geo: C(0.018, 0.018, 0.5, 6), color: '#8e979f', pos: [0.22, 0.26, 0.16] },
      { geo: C(0.018, 0.018, 0.5, 6), color: '#8e979f', pos: [-0.22, 0.26, -0.16] },
      { geo: C(0.018, 0.018, 0.5, 6), color: '#8e979f', pos: [0.22, 0.26, -0.16] },
      // push handle
      { geo: C(0.02, 0.02, 0.5, 6), color: '#2f3540', pos: [0, 0.94, -0.22], rot: [0, 0, Math.PI / 2] },
      { geo: C(0.018, 0.018, 0.42, 6), color: '#8e979f', pos: [-0.22, 0.76, -0.21], rot: [0.35, 0, 0] },
      { geo: C(0.018, 0.018, 0.42, 6), color: '#8e979f', pos: [0.22, 0.76, -0.21], rot: [0.35, 0, 0] },
      // wheels
      { geo: C(0.06, 0.06, 0.04, 8), color: '#181818', pos: [-0.22, 0.06, 0.16], rot: [0, 0, Math.PI / 2] },
      { geo: C(0.06, 0.06, 0.04, 8), color: '#181818', pos: [0.22, 0.06, 0.16], rot: [0, 0, Math.PI / 2] },
      { geo: C(0.06, 0.06, 0.04, 8), color: '#181818', pos: [-0.22, 0.06, -0.16], rot: [0, 0, Math.PI / 2] },
      { geo: C(0.06, 0.06, 0.04, 8), color: '#181818', pos: [0.22, 0.06, -0.16], rot: [0, 0, Math.PI / 2] }
    ]);
  }
  return cartGeo;
}

// Hand a shopping basket to the right arm (swings with the arm).
export function attachBasket(avatar) {
  const mesh = new THREE.Mesh(getBasketGeo(), characterMaterial);
  mesh.position.set(0.03, -0.74, 0.04);
  mesh.scale.setScalar(0.9);
  avatar.armR.add(mesh);
  avatar.basket = mesh;
}

// A small supermarket trolley pushed in front (for family shoppers).
export function attachCart(avatar) {
  const mesh = new THREE.Mesh(getCartGeo(), characterMaterial);
  mesh.position.set(0, 0, 0.56);
  mesh.castShadow = true;
  avatar.group.add(mesh);
  avatar.cart = mesh;
}

// Walk / idle animation. No allocations.
export function animateAvatar(av, dt, moving, speed) {
  if (av.cart) {
    if (av.armL) av.armL.rotation.x = -0.85;
    if (av.armR) av.armR.rotation.x = -0.85;
  }
  if (moving) {
    av.phase += dt * (5.4 + speed * 1.5);
    const s = Math.sin(av.phase);
    if (av.legL) {
      av.legL.rotation.x = s * 0.62;
      av.legR.rotation.x = -s * 0.62;
    }
    if (!av.cart) {
      av.armL.rotation.x = -s * 0.45;
      av.armR.rotation.x = s * 0.45;
    }
    av.core.position.y = Math.abs(s) * 0.028;
  } else {
    const k = Math.min(1, dt * 10);
    if (av.legL) {
      av.legL.rotation.x += (0 - av.legL.rotation.x) * k;
      av.legR.rotation.x += (0 - av.legR.rotation.x) * k;
    }
    if (!av.cart) {
      av.armL.rotation.x += (0 - av.armL.rotation.x) * k;
      av.armR.rotation.x += (0 - av.armR.rotation.x) * k;
    }
    av.phase += dt * 1.8;
    av.core.position.y += (Math.sin(av.phase) * 0.01 - av.core.position.y) * k;
  }
}

export function disposeAvatarCache() {
  for (const v of variantCache.values()) {
    v.core.dispose();
    v.armL.dispose();
    v.armR.dispose();
    v.legL?.dispose();
    v.legR?.dispose();
  }
  variantCache.clear();
  basketGeo?.dispose();
  cartGeo?.dispose();
  basketGeo = null;
  cartGeo = null;
}
