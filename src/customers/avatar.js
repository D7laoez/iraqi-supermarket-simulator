import * as THREE from 'three';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeColored, B, C, characterMaterial } from '../world/geoUtil.js';
import { ModelLibrary } from '../world/ModelLibrary.js';

// Customer / staff avatars backed by the CC0 Kenney "Mini Characters" GLBs
// (rigged 7-bone blocky characters with idle/walk/holding clips). Every instance is a
// SkeletonUtils clone sharing geometry, textures and materials with the loaded source.
// If the model pack failed to load, a single-box placeholder keeps the game playable.

const MEN = ['character-male-a', 'character-male-b', 'character-male-c', 'character-male-d', 'character-male-e'];
const WOMEN = ['character-female-a', 'character-female-b', 'character-female-c', 'character-female-d'];
const ANIMS = ['idle', 'walk', 'sprint', 'holding-right', 'holding-both', 'emote-yes', 'emote-no', 'pick-up', 'interact-right', 'static'];

const pick = (arr, rng) => arr[Math.floor(rng() * arr.length) % arr.length];

export function makeLook(rng = Math.random, forceType = null) {
  const r = rng();
  const type = forceType || (r < 0.16 ? 'kid' : r < 0.56 ? 'woman' : 'man');
  const char = type === 'woman' ? pick(WOMEN, rng) : type === 'kid' ? pick([...MEN, ...WOMEN], rng) : pick(MEN, rng);
  return {
    type,
    char,
    scale: type === 'kid' ? 0.66 : type === 'woman' ? 0.94 : 1.0
  };
}

export function staffLook(role) {
  if (role === 'cashier') return { type: 'man', char: 'character-male-b', scale: 1.0 };
  return { type: 'man', char: 'character-worker', scale: 1.0 };
}

export function createAvatar(look) {
  const group = new THREE.Group();
  const scale = look.scale || 1;
  group.scale.setScalar(scale);
  const entry = ModelLibrary.character(look.char);

  if (!entry) {
    // Fallback placeholder (models not loaded) — still a valid avatar object.
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.2, 0.26), new THREE.MeshStandardMaterial({ color: 0x8a7a60, roughness: 0.9 }));
    mesh.position.y = 0.6;
    mesh.castShadow = true;
    group.add(mesh);
    return { group, inst: mesh, mixer: null, actions: {}, current: null, normScale: 1, char: look.char, cart: null, basket: null, armBoneL: null, armBoneR: null, height: 1.72 * scale };
  }

  const inst = skeletonClone(entry.scene);
  inst.scale.setScalar(entry.normScale);
  group.add(inst);

  const mixer = new THREE.AnimationMixer(inst);
  const actions = {};
  for (const name of ANIMS) {
    const clip = THREE.AnimationClip.findByName(entry.animations, name);
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    if (name === 'idle' || name === 'walk' || name === 'holding-right' || name === 'holding-both') action.play();
    action.setEffectiveWeight(name === 'idle' ? 1 : 0);
    actions[name] = action;
  }
  const armBoneL = inst.getObjectByName('arm-left');
  const armBoneR = inst.getObjectByName('arm-right');

  return {
    group, inst, mixer, actions, current: actions.idle || null, normScale: entry.normScale,
    char: look.char, cart: null, basket: null, armBoneL, armBoneR, height: 1.72 * scale,
    armsOverridden: false
  };
}

// Cross-fade between idle and walk. `speed` scales the walk cycle.
function fadeTo(av, name, fade = 0.18) {
  const next = av.actions[name];
  if (!next || next === av.current) return;
  const prev = av.current;
  next.reset();
  next.setEffectiveWeight(1);
  next.setEffectiveTimeScale(1);
  next.play();
  if (prev) prev.crossFadeTo(next, fade, false);
  av.current = next;
}

// Walk / idle playback; pushes the shopping trolley pose when a cart is attached.
export function animateAvatar(av, dt, moving, speed) {
  if (!av.mixer) return;
  if (moving) {
    fadeTo(av, speed > 1.4 ? 'sprint' : 'walk');
    if (av.current) av.current.setEffectiveTimeScale(Math.min(1.5, 0.8 + speed * 0.22));
  } else {
    fadeTo(av, 'idle');
  }
  av.mixer.update(dt);
  // Pushing a trolley: reset both arm bones to a forward reach after the mixer writes them
  if (av.cart && av.armBoneL && av.armBoneR) {
    av.armBoneL.rotation.set(-1.22, 0, -0.12);
    av.armBoneR.rotation.set(-1.22, 0, 0.12);
  }
}

// ---------------- accessories (shared geometries, handle-top at y = 0 so they hang from the hand)
let basketGeo = null;
let cartGeo = null;

function getBasketGeo() {
  if (!basketGeo) {
    // handle top at y = 0, basket body hangs below to about y = -0.36
    basketGeo = mergeColored([
      { geo: B(0.3, 0.02, 0.2), color: '#c9a04b', pos: [0, -0.34, 0] },
      { geo: B(0.3, 0.16, 0.02), color: '#c9a04b', pos: [0, -0.26, 0.09] },
      { geo: B(0.3, 0.16, 0.02), color: '#c9a04b', pos: [0, -0.26, -0.09] },
      { geo: B(0.02, 0.16, 0.18), color: '#c9a04b', pos: [-0.14, -0.26, 0] },
      { geo: B(0.02, 0.16, 0.18), color: '#c9a04b', pos: [0.14, -0.26, 0] },
      { geo: B(0.02, 0.2, 0.02), color: '#6d6d6d', pos: [-0.12, -0.1, 0] },
      { geo: B(0.02, 0.2, 0.02), color: '#6d6d6d', pos: [0.12, -0.1, 0] },
      { geo: B(0.26, 0.02, 0.02), color: '#6d6d6d', pos: [0, 0, 0] }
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

// Hand a shopping basket at the character's right side (group space = metres).
// A group-level mount avoids the skinned arm bone carrying the basket through the torso.
export function attachBasket(av) {
  const mesh = new THREE.Mesh(getBasketGeo(), characterMaterial);
  mesh.castShadow = true;
  mesh.position.set(-0.45, 0.6, 0.14);
  mesh.scale.setScalar(1.0);
  av.group.add(mesh);
  av.basket = mesh;
}

// A small supermarket trolley pushed in front (for family shoppers).
export function attachCart(av) {
  const mesh = new THREE.Mesh(getCartGeo(), characterMaterial);
  mesh.position.set(0, 0, 0.72);
  mesh.castShadow = true;
  av.group.add(mesh);
  av.cart = mesh;
}

export function disposeAvatarCache() {
  // Geometry lives in ModelLibrary now; instances are discarded by the customer dispose().
}
