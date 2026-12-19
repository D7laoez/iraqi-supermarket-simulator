import * as THREE from 'three';
import { PRODUCT_MAP } from '../data/products.js';
import { CONFIG } from '../core/config.js';

const cache = new Map();

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(c, key, { repeat = null, aniso = 4 } = {}) {
  if (key && cache.has(key)) return cache.get(key);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  if (key) cache.set(key, t);
  return t;
}

function noise(ctx, w, h, alpha = 0.06, count = 900) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const g = Math.random() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${g},${g},${g},${alpha * Math.random()})`;
    ctx.fillRect(x, y, 2, 2);
  }
}

// 256px ceramic floor tile, 4 tiles per canvas. Repeat handles tiling.
export function floorTexture() {
  const c = canvas(256, 256);
  const x = c.getContext('2d');
  x.fillStyle = '#d9d4cb';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      const ox = i * 128;
      const oy = j * 128;
      const shade = 208 + ((i + j) % 2) * 10;
      x.fillStyle = `rgb(${shade + 14},${shade + 10},${shade})`;
      x.fillRect(ox + 3, oy + 3, 122, 122);
      x.strokeStyle = 'rgba(90,85,78,0.35)';
      x.lineWidth = 3;
      x.strokeRect(ox + 2, oy + 2, 124, 124);
    }
  }
  noise(x, 256, 256, 0.05, 1400);
  return toTexture(c, 'floor', { repeat: [9, 7] });
}

export function backroomFloorTexture() {
  const c = canvas(128, 128);
  const x = c.getContext('2d');
  x.fillStyle = '#8f9195';
  x.fillRect(0, 0, 128, 128);
  noise(x, 128, 128, 0.1, 1200);
  x.strokeStyle = 'rgba(40,40,45,0.35)';
  x.lineWidth = 2;
  x.strokeRect(1, 1, 126, 126);
  return toTexture(c, 'backfloor', { repeat: [5, 4] });
}

export function wallTexture() {
  const c = canvas(128, 128);
  const x = c.getContext('2d');
  x.fillStyle = '#e9e2d4';
  x.fillRect(0, 0, 128, 128);
  noise(x, 128, 128, 0.04, 700);
  return toTexture(c, 'wall', { repeat: [4, 2] });
}

export function brickTexture() {
  const c = canvas(256, 256);
  const x = c.getContext('2d');
  x.fillStyle = '#c8a27a';
  x.fillRect(0, 0, 256, 256);
  const bw = 64, bh = 32;
  for (let r = 0; r < 8; r++) {
    for (let col = -1; col < 5; col++) {
      const off = (r % 2) * (bw / 2);
      const px = col * bw + off;
      const py = r * bh;
      const v = 175 + Math.floor(Math.random() * 30);
      x.fillStyle = `rgb(${v + 20},${v - 20},${v - 65})`;
      x.fillRect(px + 2, py + 2, bw - 4, bh - 4);
    }
  }
  return toTexture(c, 'brick', { repeat: [6, 2] });
}

export function asphaltTexture() {
  const c = canvas(256, 256);
  const x = c.getContext('2d');
  x.fillStyle = '#33363b';
  x.fillRect(0, 0, 256, 256);
  noise(x, 256, 256, 0.16, 4000);
  return toTexture(c, 'asphalt', { repeat: [8, 8] });
}

export function sidewalkTexture() {
  const c = canvas(128, 128);
  const x = c.getContext('2d');
  x.fillStyle = '#b9b5ad';
  x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 2; j++) {
      const v = 175 + ((i + j) % 2) * 12;
      x.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
      x.fillRect(i * 32 + 1, j * 64 + 1, 30, 62);
    }
  }
  noise(x, 128, 128, 0.05, 500);
  return toTexture(c, 'sidewalk', { repeat: [14, 2] });
}

// Generic text plate texture (signs, wall panels, category headers).
export function textTexture(key, text, { w = 256, h = 128, bg = '#1b1f24', fg = '#ffffff', border = null, font = 'bold 44px Cairo, sans-serif', size = 44, sub = '' } = {}) {
  if (cache.has(key)) return cache.get(key);
  const c = canvas(w, h);
  const x = c.getContext('2d');
  x.fillStyle = bg;
  x.fillRect(0, 0, w, h);
  if (border) {
    x.strokeStyle = border;
    x.lineWidth = Math.max(4, w * 0.02);
    x.strokeRect(4, 4, w - 8, h - 8);
  }
  x.fillStyle = fg;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.direction = 'rtl';
  x.font = `bold ${size}px Cairo, sans-serif`;
  x.fillText(text, w / 2, sub ? h * 0.42 : h / 2, w - 16);
  if (sub) {
    x.font = '600 22px Cairo, sans-serif';
    x.fillStyle = 'rgba(255,255,255,0.75)';
    x.fillText(sub, w / 2, h * 0.74, w - 16);
  }
  return toTexture(c, key);
}

// Product label: color band + emoji + Arabic name. Used on instanced product meshes.
export function labelTexture(pid) {
  const key = `label:${pid}`;
  if (cache.has(key)) return cache.get(key);
  const p = PRODUCT_MAP[pid];
  const c = canvas(128, 128);
  const x = c.getContext('2d');
  x.fillStyle = p.color2;
  x.fillRect(0, 0, 128, 128);
  x.fillStyle = p.color;
  x.fillRect(0, 0, 128, 34);
  x.fillRect(0, 108, 128, 20);
  x.font = '44px sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(p.icon, 64, 72);
  x.fillStyle = p.color2 === '#ffffff' ? '#1b1b1b' : '#ffffff';
  x.font = 'bold 17px Cairo, sans-serif';
  x.direction = 'rtl';
  x.fillText(p.name.slice(0, 14), 64, 17, 120);
  x.fillStyle = p.color === '#ffffff' ? '#1b1b1b' : p.color;
  x.font = 'bold 13px Cairo, sans-serif';
  x.fillText(p.cat === 'drinks' ? 'مشروبات' : p.cat === 'food' ? 'أغذية' : p.cat === 'cleaning' ? 'منظفات' : p.cat === 'sweets' ? 'حلويات' : 'منزلي', 64, 118, 116);
  const t = toTexture(c, key, { aniso: 2 });
  return t;
}

// Small label strip for storage bins.
export function binLabelTexture(pid) {
  const key = `binlabel:${pid}`;
  if (cache.has(key)) return cache.get(key);
  const p = PRODUCT_MAP[pid];
  const c = canvas(128, 64);
  const x = c.getContext('2d');
  x.fillStyle = '#f5f1e6';
  x.fillRect(0, 0, 128, 64);
  x.fillStyle = p.color;
  x.fillRect(0, 0, 12, 64);
  x.fillStyle = '#1c1c1c';
  x.font = 'bold 17px Cairo, sans-serif';
  x.direction = 'rtl';
  x.textAlign = 'right';
  x.textBaseline = 'middle';
  x.fillText(p.name.slice(0, 16), 122, 24, 104);
  x.font = '20px sans-serif';
  x.textAlign = 'left';
  x.fillText(p.icon, 16, 32);
  x.font = 'bold 12px Cairo, sans-serif';
  x.fillStyle = '#555';
  x.fillText(CONFIG.CATEGORY_NAMES[p.cat], 122, 48, 100);
  return toTexture(c, key, { aniso: 2 });
}

export function posterTexture(key, title, sub, bg = '#0f5132', fg = '#ffffff') {
  return textTexture(key, title, { w: 256, h: 320, bg, fg, size: 40, sub, border: 'rgba(255,255,255,0.25)' });
}

export function getCachedTexture(key) {
  return cache.get(key) || null;
}
