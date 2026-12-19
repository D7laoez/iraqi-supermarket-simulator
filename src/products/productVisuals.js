import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Procedural product geometry: one merged BufferGeometry per shape family.
// Origin is at the bottom center so instances sit on shelf boards.
const baseCache = new Map();

function merge(parts) {
  const geos = parts.map(({ geo, x = 0, y = 0, z = 0 }) => {
    const g = geo.clone();
    g.translate(x, y, z);
    return g;
  });
  const out = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return out;
}

function buildShape(shape) {
  switch (shape) {
    case 'bottle':
      return merge([
        { geo: new THREE.CylinderGeometry(0.038, 0.042, 0.19, 10), y: 0.095 },
        { geo: new THREE.CylinderGeometry(0.02, 0.035, 0.055, 10), y: 0.2175 },
        { geo: new THREE.CylinderGeometry(0.022, 0.022, 0.025, 10), y: 0.2575 }
      ]);
    case 'can':
      return merge([
        { geo: new THREE.CylinderGeometry(0.04, 0.04, 0.13, 12), y: 0.065 },
        { geo: new THREE.CylinderGeometry(0.036, 0.04, 0.012, 12), y: 0.136 }
      ]);
    case 'box':
      return merge([{ geo: new THREE.BoxGeometry(0.14, 0.2, 0.1), y: 0.1 }]);
    case 'bag':
      return merge([
        { geo: new THREE.BoxGeometry(0.15, 0.2, 0.075), y: 0.1 },
        { geo: new THREE.BoxGeometry(0.06, 0.03, 0.05), y: 0.212 }
      ]);
    case 'carton':
      return merge([
        { geo: new THREE.BoxGeometry(0.092, 0.21, 0.092), y: 0.105 },
        { geo: new THREE.CylinderGeometry(0.02, 0.02, 0.03, 8), x: 0.02, y: 0.225 }
      ]);
    case 'jar':
      return merge([
        { geo: new THREE.CylinderGeometry(0.05, 0.05, 0.115, 12), y: 0.0575 },
        { geo: new THREE.CylinderGeometry(0.053, 0.053, 0.022, 12), y: 0.126 }
      ]);
    case 'pouch':
      return merge([{ geo: new THREE.BoxGeometry(0.12, 0.16, 0.05), y: 0.08 }]);
    case 'pack':
      return merge([{ geo: new THREE.BoxGeometry(0.16, 0.12, 0.1), y: 0.06 }]);
    case 'roll':
      return merge([{ geo: new THREE.CylinderGeometry(0.058, 0.058, 0.15, 12), y: 0.075 }]);
    default:
      return merge([{ geo: new THREE.BoxGeometry(0.14, 0.16, 0.1), y: 0.08 }]);
  }
}

export function shapeGeometry(shape) {
  if (!baseCache.has(shape)) baseCache.set(shape, buildShape(shape));
  return baseCache.get(shape);
}

// Placement variants: products are scaled per shape so a shelf row reads well.
export const SHAPE_HEIGHT = {
  bottle: 0.27, can: 0.148, box: 0.2, bag: 0.228, carton: 0.24, jar: 0.137, pouch: 0.16, pack: 0.12, roll: 0.15
};

export function disposeShapeCache() {
  for (const g of baseCache.values()) g.dispose();
  baseCache.clear();
}
