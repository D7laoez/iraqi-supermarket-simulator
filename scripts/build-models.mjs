// Builds compact runtime assets from the CC0 Kenney kits in .cache/kenney (fetch with fetch-assets.mjs).
// - Food Kit + Car Kit  -> one binary pack (public/assets/models/models.bin + models.json) with merged,
//   normalized geometries (POSITION/NORMAL/TEXCOORD_0 + index, no TANGENT -> ~40% smaller) and one
//   palette texture per kit.
// - Mini Characters     -> raw GLB copies (rigged + animated) + palette texture.
// Usage: node scripts/build-models.mjs
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve('.cache/kenney');
const OUT = path.resolve('public/assets/models');
const CHAR_DIR = path.join(OUT, 'characters');
const LIC_DIR = path.join(OUT, 'licenses');

// Every model is normalised so its LARGEST dimension is 1.0 (base at Y=0, centred on X/Z);
// at runtime products are scaled by SHAPE_HEIGHT[shape] · size.
const FOOD_MODELS = [
  'soda-bottle', 'wine-red', 'bottle-oil', 'carton', 'wine-white', 'carton-small', 'honey', 'soda-can',
  'bottle-musterd', 'loaf-round', 'bag', 'bag-flat', 'egg', 'paprika', 'can-small', 'cheese', 'pizza-box',
  'chocolate', 'candy-bar', 'cookie', 'chocolate-wrapper', 'ice-cream-cup', 'pot', 'plate'
];
const CAR_MODELS = ['sedan', 'hatchback-sports', 'suv', 'van', 'taxi', 'delivery'];
const CAR_LENGTH = 4.3; // metres, the car's footprint along X after normalisation
const CHARACTERS = [
  'character-male-a', 'character-male-b', 'character-male-c', 'character-male-d', 'character-male-e',
  'character-female-a', 'character-female-b', 'character-female-c', 'character-female-d', 'character-worker'
];

// ---------------------------------------------------------------- glb parsing
function readGLB(file) {
  const b = fs.readFileSync(file);
  const magic = b.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error(`not a glb: ${file}`);
  const jsonLen = b.readUInt32LE(12);
  const json = JSON.parse(b.slice(20, 20 + jsonLen).toString('utf8'));
  const binLen = b.readUInt32LE(20 + jsonLen);
  const bin = b.subarray(28 + jsonLen, 28 + jsonLen + binLen);
  return { json, bin };
}

const COMP = {
  5120: { size: 1, read: (dv, o) => dv.getInt8(o), norm: (v) => Math.max(v / 127, -1) },
  5121: { size: 1, read: (dv, o) => dv.getUint8(o), norm: (v) => v / 255 },
  5122: { size: 2, read: (dv, o) => dv.getInt16(o, true), norm: (v) => Math.max(v / 32767, -1) },
  5123: { size: 2, read: (dv, o) => dv.getUint16(o, true), norm: (v) => v / 65535 },
  5125: { size: 4, read: (dv, o) => dv.getUint32(o, true), norm: (v) => v },
  5126: { size: 4, read: (dv, o) => dv.getFloat32(o, true), norm: (v) => v }
};
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function readAccessor(gl, bin, index) {
  const acc = gl.accessors[index];
  const bv = gl.bufferViews[acc.bufferView];
  const comp = COMP[acc.componentType];
  const n = NCOMP[acc.type];
  const stride = bv.byteStride || comp.size * n;
  const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const out = Number.isInteger(acc.componentType) && acc.componentType === 5126
    ? new Float32Array(acc.count * n)
    : new Float32Array(acc.count * n);
  const normalize = acc.normalized && acc.componentType !== 5126;
  for (let i = 0; i < acc.count; i++) {
    const off = base + i * stride;
    for (let c = 0; c < n; c++) {
      const v = comp.read(dv, off + c * comp.size);
      out[i * n + c] = normalize ? comp.norm(v) : v;
    }
  }
  return { data: out, n, count: acc.count };
}

// ---------------------------------------------------------------- matrix helpers (column-major)
function mat4Identity() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}
function mat4Mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}
function nodeMatrix(n) {
  if (n.matrix) return n.matrix.slice();
  const [tx, ty, tz] = n.translation || [0, 0, 0];
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale || [1, 1, 1];
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    tx, ty, tz, 1
  ];
}
function invTranspose3(m) {
  const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C || 1;
  const inv = [A / det, B / det, C / det, (c * h - b * i) / det, (a * i - c * g) / det, (b * g - a * h) / det, (b * f - c * e) / det, (c * d - a * f) / det, (a * e - b * d) / det];
  // inv is row-major inverse; the inverse-transpose (column-major storage) equals the same values arranged for mat*vec
  return inv;
}
function applyMat4(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14]
  ];
}
function applyNormal(nm, x, y, z) {
  // nm stored as row-major 3x3 inverse-transpose: out = nm^T * v (i.e. rows are columns of inv)
  const ox = nm[0] * x + nm[3] * y + nm[6] * z;
  const oy = nm[1] * x + nm[4] * y + nm[7] * z;
  const oz = nm[2] * x + nm[5] * y + nm[8] * z;
  const l = Math.hypot(ox, oy, oz) || 1;
  return [ox / l, oy / l, oz / l];
}

// Merge every mesh primitive of a glb into one geometry applying node world transforms.
function extractMerged(file) {
  const { json: gl, bin } = readGLB(file);
  const pos = [];
  const nrm = [];
  const uv = [];
  const idx = [];
  const visit = (nodeIdx, parentM) => {
    const node = gl.nodes[nodeIdx];
    const world = mat4Mul(parentM, nodeMatrix(node));
    if (node.mesh !== undefined) {
      const nm = invTranspose3(world);
      for (const prim of gl.meshes[node.mesh].primitives) {
        const P = readAccessor(gl, bin, prim.attributes.POSITION);
        const N = prim.attributes.NORMAL !== undefined ? readAccessor(gl, bin, prim.attributes.NORMAL) : null;
        const T = prim.attributes.TEXCOORD_0 !== undefined ? readAccessor(gl, bin, prim.attributes.TEXCOORD_0) : null;
        const base = pos.length / 3;
        for (let i = 0; i < P.count; i++) {
          const p = applyMat4(world, P.data[i * 3], P.data[i * 3 + 1], P.data[i * 3 + 2]);
          pos.push(p[0], p[1], p[2]);
          if (N) {
            const nn = applyNormal(nm, N.data[i * 3], N.data[i * 3 + 1], N.data[i * 3 + 2]);
            nrm.push(nn[0], nn[1], nn[2]);
          } else {
            nrm.push(0, 1, 0);
          }
          if (T) uv.push(T.data[i * 2], T.data[i * 2 + 1]);
          else uv.push(0, 0);
        }
        if (prim.indices !== undefined) {
          const I = readAccessor(gl, bin, prim.indices);
          for (let i = 0; i < I.count; i++) idx.push(base + I.data[i]);
        } else {
          for (let i = 0; i < P.count; i++) idx.push(base + i);
        }
      }
    }
    for (const c of node.children || []) visit(c, world);
  };
  const scene = gl.scenes[gl.scene ?? 0];
  for (const root of scene.nodes) visit(root, mat4Identity());
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint32Array(idx) };
}

// Normalise: optional Y rotation, uniform scale, centre on X/Z, base at Y=0.
function normalise(geo, opts) {
  const { pos, nrm } = geo;
  const rotY = opts.rotY || 0;
  if (rotY) {
    const c = Math.cos(rotY), s = Math.sin(rotY);
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], z = pos[i + 2];
      pos[i] = x * c + z * s;
      pos[i + 2] = -x * s + z * c;
      const nx = nrm[i], nz = nrm[i + 2];
      nrm[i] = nx * c + nz * s;
      nrm[i + 2] = -nx * s + nz * c;
    }
  }
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      if (pos[i + k] < min[k]) min[k] = pos[i + k];
      if (pos[i + k] > max[k]) max[k] = pos[i + k];
    }
  }
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  let s;
  if (opts.fitLength) s = opts.fitLength / size[0];
  else if (opts.fitHeight) s = opts.fitHeight / size[1];
  else s = 1 / Math.max(size[0], size[1], size[2]);
  const cx = (min[0] + max[0]) / 2;
  const cz = (min[2] + max[2]) / 2;
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] = (pos[i] - cx) * s;
    pos[i + 1] = (pos[i + 1] - min[1]) * s;
    pos[i + 2] = (pos[i + 2] - cz) * s;
  }
  return { size: [size[0] * s, size[1] * s, size[2] * s], scale: s };
}

// ---------------------------------------------------------------- pack
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(CHAR_DIR, { recursive: true });
fs.mkdirSync(LIC_DIR, { recursive: true });

const chunks = [];
let offset = 0;
const put = (typed) => {
  const pad = (4 - (offset % 4)) % 4;
  if (pad) {
    chunks.push(Buffer.alloc(pad));
    offset += pad;
  }
  const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
  chunks.push(buf);
  const at = offset;
  offset += buf.length;
  return at;
};

const manifest = { version: 1, models: {} };
function packModel(key, file, normOpts) {
  const geo = extractMerged(file);
  const info = normalise(geo, normOpts);
  const vCount = geo.pos.length / 3;
  const iCount = geo.idx.length;
  const idxArr = vCount < 65536 ? new Uint16Array(geo.idx) : geo.idx;
  const posOff = put(geo.pos);
  const nrmOff = put(geo.nrm);
  const uvOff = put(geo.uv);
  const idxOff = put(idxArr);
  manifest.models[key] = {
    v: vCount, i: iCount, idxType: vCount < 65536 ? 'u16' : 'u32',
    pos: posOff, nrm: nrmOff, uv: uvOff, idx: idxOff,
    size: info.size.map((v) => Number(v.toFixed(3)))
  };
  console.log(`  ${key.padEnd(32)} v=${String(vCount).padStart(5)} tris=${String(iCount / 3).padStart(5)} size=${info.size.map((v) => v.toFixed(2)).join('x')}`);
}

console.log('food models:');
for (const name of FOOD_MODELS) packModel(`food/${name}`, path.join(SRC, 'food-kit/Models/GLB format', `${name}.glb`), {});
console.log('car models:');
for (const name of CAR_MODELS) packModel(`car/${name}`, path.join(SRC, 'car-kit/Models/GLB format', `${name}.glb`), { rotY: Math.PI / 2, fitLength: CAR_LENGTH });

const bin = Buffer.concat(chunks);
fs.writeFileSync(path.join(OUT, 'models.bin'), bin);
fs.writeFileSync(path.join(OUT, 'models.json'), JSON.stringify(manifest));
console.log(`packed ${Object.keys(manifest.models).length} models -> models.bin ${(bin.length / 1024).toFixed(0)} KB`);

// palette textures (NearestFilter at runtime keeps palette colours crisp)
fs.copyFileSync(path.join(SRC, 'food-kit/Models/GLB format/Textures/colormap.png'), path.join(OUT, 'food-colormap.png'));
fs.copyFileSync(path.join(SRC, 'car-kit/Models/GLB format/Textures/colormap.png'), path.join(OUT, 'car-colormap.png'));

// characters: raw GLBs + their palette
let charBytes = 0;
for (const name of CHARACTERS) {
  const from = path.join(SRC, 'mini-characters/Models/GLB format', `${name}.glb`);
  fs.copyFileSync(from, path.join(CHAR_DIR, `${name}.glb`));
  charBytes += fs.statSync(from).size;
}
fs.mkdirSync(path.join(CHAR_DIR, 'Textures'), { recursive: true });
fs.copyFileSync(path.join(SRC, 'mini-characters/Models/GLB format/Textures/colormap.png'), path.join(CHAR_DIR, 'Textures/colormap.png'));
manifest.characters = CHARACTERS;
fs.writeFileSync(path.join(OUT, 'models.json'), JSON.stringify(manifest));
console.log(`characters: ${CHARACTERS.length} glb, ${(charBytes / 1024).toFixed(0)} KB`);

// licenses
for (const [kit, label] of [['food-kit', 'Food Kit'], ['car-kit', 'Car Kit'], ['mini-characters', 'Mini Characters']]) {
  fs.copyFileSync(path.join(SRC, kit, 'License.txt'), path.join(LIC_DIR, `kenney-${kit}-License.txt`));
  void label;
}
console.log('licenses copied; total public/assets/models =', (fs.readdirSync(OUT, { recursive: true }).length), 'entries');
