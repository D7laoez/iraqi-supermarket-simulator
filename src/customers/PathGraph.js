// Fixed walk graph for the store interior, back aisle, queue line and the outside pavement.
// Every edge is a straight, obstacle-free corridor at walking height.
export const NODES = {
  E0: [0, 2.6],      // outside on the pavement
  E1: [0, 1.1],      // just outside the door
  E2: [0, -1.3],     // just inside the door
  Q0: [3.6, -1.05],  // front of the queue (at the register)
  Q1: [2.2, -1.05],
  Q2: [0.8, -1.05],
  Q3: [-0.6, -1.05],
  V1: [-7.6, -3.0],  // fridge spots (left aisle)
  V2: [-7.6, -5.2],
  F1: [-7.6, -4.3],  // front cross aisle
  F2: [-4.1, -4.3],
  F3: [0, -4.3],
  F4: [4.1, -4.3],
  F5: [7.4, -4.3],
  M1: [-7.6, -7.4],  // mid aisle (gondola side spots)
  M2: [-4.1, -7.4],
  M3: [0, -7.4],
  M4: [4.1, -7.4],
  M5: [7.4, -7.4],
  V4: [-7.6, -9.6],  // 4th fridge spot
  B1: [-7.6, -10.4], // back cross aisle
  B2: [-4.1, -10.4],
  B3: [0, -10.4],
  B4: [4.1, -10.4],
  B5: [7.4, -10.4],
  Xa: [8.6, -7.0],   // annex (only after store_expand)
  Xb: [9.3, -7.0],
  Xc: [11.15, -7.0],
  Xd: [13.0, -7.0]
};

export const EDGES = [
  ['E0', 'E1'], ['E1', 'E2'], ['E2', 'F3'], ['E2', 'Q3'],
  ['Q0', 'Q1'], ['Q1', 'Q2'], ['Q2', 'Q3'], ['Q0', 'E2'],
  ['F1', 'F2'], ['F2', 'F3'], ['F3', 'F4'], ['F4', 'F5'],
  ['F1', 'V1'], ['V1', 'V2'], ['V2', 'M1'], ['F1', 'M1'], ['M1', 'V4'], ['V4', 'B1'],
  ['F2', 'M2'], ['F3', 'M3'], ['F4', 'M4'], ['F5', 'M5'],
  ['M1', 'B1'], ['M2', 'B2'], ['M3', 'B3'], ['M4', 'B4'], ['M5', 'B5'],
  ['B1', 'B2'], ['B2', 'B3'], ['B3', 'B4'], ['B4', 'B5'],
  ['M5', 'Xa'], ['Xa', 'Xb'], ['Xb', 'Xc'], ['Xc', 'Xd']
];

export class PathGraph {
  constructor() {
    this.adj = new Map();
    for (const id of Object.keys(NODES)) this.adj.set(id, []);
    for (const [a, b] of EDGES) {
      this.adj.get(a).push(b);
      this.adj.get(b).push(a);
    }
  }

  pos(id) {
    const n = NODES[id];
    return n ? { x: n[0], z: n[1] } : null;
  }

  nearest(x, z) {
    let best = 'E2';
    let bestD = Infinity;
    for (const [id, [nx, nz]] of Object.entries(NODES)) {
      const dx = nx - x;
      const dz = nz - z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
    return best;
  }

  // BFS path (unweighted; graph is tiny). Returns array of node ids from -> to, or null.
  findPath(from, to) {
    if (from === to) return [from];
    if (!this.adj.has(from) || !this.adj.has(to)) return null;
    const prev = new Map([[from, null]]);
    const queue = [from];
    while (queue.length) {
      const cur = queue.shift();
      for (const next of this.adj.get(cur)) {
        if (prev.has(next)) continue;
        prev.set(next, cur);
        if (next === to) {
          const path = [to];
          let p = cur;
          while (p !== null) {
            path.push(p);
            p = prev.get(p);
          }
          return path.reverse();
        }
        queue.push(next);
      }
    }
    return null;
  }

  // Path starting from the nearest node to (x,z) to the target node.
  pathFromPos(x, z, to) {
    return this.findPath(this.nearest(x, z), to);
  }
}
