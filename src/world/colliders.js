// 2D AABB colliders + circle-vs-AABB push-out. Everything in the supermarket is
// axis-aligned at floor level, so XZ boxes + walkable circle is enough.
export class Colliders {
  constructor() {
    this.boxes = [];
    this._id = 0;
  }

  add(minX, maxX, minZ, maxZ, tag = '') {
    const box = { id: ++this._id, minX, maxX, minZ, maxZ, tag, enabled: true };
    this.boxes.push(box);
    return box;
  }

  remove(box) {
    if (!box) return;
    box.enabled = false;
    const i = this.boxes.indexOf(box);
    if (i >= 0) this.boxes.splice(i, 1);
  }

  removeByTag(tag) {
    this.boxes = this.boxes.filter((b) => b.tag !== tag);
  }

  blocked(x, z, r = 0) {
    for (const b of this.boxes) {
      if (!b.enabled) continue;
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }

  // Push a circle at (x,z) out of every overlapping box. Mutates and returns {x,z}.
  resolve(pos, r) {
    let x = pos.x;
    let z = pos.z;
    for (let pass = 0; pass < 2; pass++) {
      for (const b of this.boxes) {
        if (!b.enabled) continue;
        const cx = Math.max(b.minX, Math.min(x, b.maxX));
        const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
        let dx = x - cx;
        let dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const push = r - d;
          x += (dx / d) * push;
          z += (dz / d) * push;
        } else {
          // Center is inside the box: exit through nearest face.
          const left = x - b.minX;
          const right = b.maxX - x;
          const top = z - b.minZ;
          const bottom = b.maxZ - z;
          const m = Math.min(left, right, top, bottom);
          if (m === left) x = b.minX - r;
          else if (m === right) x = b.maxX + r;
          else if (m === top) z = b.minZ - r;
          else z = b.maxZ + r;
        }
      }
    }
    pos.x = x;
    pos.z = z;
    return pos;
  }
}
