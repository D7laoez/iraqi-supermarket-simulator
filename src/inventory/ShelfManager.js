import { CONFIG } from '../core/config.js';
import { Shelf } from './Shelf.js';

// Shelf layout. x/z are world metres, rotY in radians.
// rotY = 0      -> length runs along Z, sides face +X (side 0) and -X (side 1)
// rotY = PI/2   -> length runs along X, side 0 faces -Z, side 1 faces +Z
// rotY = PI     -> length runs along Z, side 0 faces -X
const GONDOLA = { depth: 0.9, height: 1.9, rows: 4, cols: 3, sides: [0, 1] };
const FRIDGE = { depth: 0.75, height: 2.2, rows: 4, cols: 3, sides: [0], isFridge: true };
const WALL = { depth: 0.6, height: 2.1, rows: 4, cols: 7, sides: [1] };

export const SHELF_DEFS = [
  // --- base store ---
  { id: 'g_drinks', x: -6.0, z: -7.4, rotY: 0, length: 3.6, category: 'drinks', ...GONDOLA },
  { id: 'g_food', x: -2.2, z: -7.4, rotY: 0, length: 3.6, category: 'food', ...GONDOLA },
  { id: 'f1', x: -8.55, z: -3.0, rotY: 0, length: 1.8, category: 'drinks', ...FRIDGE },
  { id: 'f2', x: -8.55, z: -5.2, rotY: 0, length: 1.8, category: 'drinks', ...FRIDGE },
  // --- upgrades ---
  { id: 'g_cleaning', requires: 'unlock_cleaning', x: 2.2, z: -7.4, rotY: 0, length: 3.6, category: 'cleaning', ...GONDOLA },
  { id: 'g_sweets', requires: 'unlock_sweets', x: 6.0, z: -7.4, rotY: 0, length: 3.6, category: 'sweets', ...GONDOLA },
  { id: 'w_household', requires: 'unlock_household', x: -5.0, z: -11.5, rotY: Math.PI / 2, length: 4.6, category: 'household', ...WALL },
  { id: 'f3', requires: 'fridges', x: -8.55, z: -7.4, rotY: 0, length: 1.8, category: 'drinks', ...FRIDGE },
  { id: 'f4', requires: 'fridges', x: -8.55, z: -9.6, rotY: 0, length: 1.8, category: 'drinks', ...FRIDGE },
  { id: 'g_extra', requires: 'extra_shelves', x: -5.9, z: -2.3, rotY: 0, length: 2.4, category: 'any', ...GONDOLA },
  { id: 'a1', requires: 'store_expand', x: 10.1, z: -7.0, rotY: 0, length: 3.0, category: 'any', ...GONDOLA },
  { id: 'a2', requires: 'store_expand', x: 12.2, z: -7.0, rotY: 0, length: 3.0, category: 'food', ...GONDOLA }
];

// Preferred walking nodes (PathGraph ids) customers stand on to browse each shelf.
export const SHELF_APPROACH = {
  g_drinks: ['M1', 'M2'],
  g_food: ['M2', 'M4'],
  f1: ['V1'],
  f2: ['V2'],
  g_cleaning: ['M3', 'M4'],
  g_sweets: ['M4', 'M5'],
  w_household: ['B2', 'B3'],
  f3: ['M1'],
  f4: ['V4'],
  g_extra: ['F1', 'F2'],
  a1: ['Xb', 'Xc'],
  a2: ['Xc', 'Xd']
};

export class ShelfManager {
  constructor(world) {
    this.world = world;
    this.shelves = new Map();
  }

  rebuild(owned) {
    const wanted = SHELF_DEFS.filter((d) => !d.requires || owned.has(d.requires));
    for (const def of wanted) {
      if (this.shelves.has(def.id)) continue;
      const shelf = new Shelf(this.world, def);
      this.shelves.set(def.id, shelf);
      this.world.scene.add(shelf.group);
      this.world.registerShelf(shelf);
    }
    const wantedIds = new Set(wanted.map((d) => d.id));
    for (const [id, shelf] of [...this.shelves]) {
      if (wantedIds.has(id)) continue;
      // Return stocked units to storage so nothing is lost when a shelf is removed.
      for (const slot of shelf.slots) {
        if (slot && slot.count > 0) this.world.inventory.addStorage(slot.pid, slot.count, true);
      }
      this.world.unregisterShelf(shelf);
      this.world.scene.remove(shelf.group);
      shelf.dispose();
      this.shelves.delete(id);
    }
    this.world.onShelvesChanged();
  }

  list() {
    return [...this.shelves.values()];
  }

  get(id) {
    return this.shelves.get(id) || null;
  }

  hasCategory(cat) {
    for (const s of this.shelves.values()) if (s.category === cat) return true;
    return false;
  }

  place(shelfId, slotIdx, pid) {
    const shelf = this.shelves.get(shelfId);
    if (!shelf) return false;
    const slot = shelf.slots[slotIdx];
    if (!slot) {
      shelf.slots[slotIdx] = { pid, count: 1 };
      return true;
    }
    if (slot.pid !== pid || slot.count >= CONFIG.SLOT_CAP) return false;
    slot.count++;
    return true;
  }

  take(shelfId, slotIdx, n = 1) {
    const shelf = this.shelves.get(shelfId);
    if (!shelf) return 0;
    const slot = shelf.slots[slotIdx];
    if (!slot) return 0;
    const removed = Math.min(n, slot.count);
    slot.count -= removed;
    if (slot.count <= 0) shelf.slots[slotIdx] = null;
    return removed;
  }

  // Find a slot holding `pid`. Prefer the given shelf id list, then category shelves, then any.
  findSlotWith(pid, preferShelfIds = []) {
    const tryShelf = (shelf) => {
      if (!shelf) return null;
      for (let i = 0; i < shelf.slots.length; i++) {
        const slot = shelf.slots[i];
        if (slot && slot.pid === pid && slot.count > 0) return { shelf, slotIdx: i };
      }
      return null;
    };
    for (const id of preferShelfIds) {
      const hit = tryShelf(this.shelves.get(id));
      if (hit) return hit;
    }
    return null;
  }

  // Any slot anywhere holding pid
  findAnySlot(pid) {
    for (const shelf of this.shelves.values()) {
      for (let i = 0; i < shelf.slots.length; i++) {
        const slot = shelf.slots[i];
        if (slot && slot.pid === pid && slot.count > 0) return { shelf, slotIdx: i };
      }
    }
    return null;
  }

  totalOf(pid) {
    let n = 0;
    for (const shelf of this.shelves.values()) {
      for (const slot of shelf.slots) if (slot && slot.pid === pid) n += slot.count;
    }
    return n;
  }

  totalUnits() {
    let n = 0;
    for (const shelf of this.shelves.values()) {
      for (const slot of shelf.slots) if (slot) n += slot.count;
    }
    return n;
  }

  emptySlots(shelf) {
    const out = [];
    for (let i = 0; i < shelf.slots.length; i++) if (!shelf.slots[i]) out.push(i);
    return out;
  }

  snapshot() {
    const out = {};
    for (const [id, shelf] of this.shelves) {
      out[id] = shelf.slots.map((s) => (s ? { pid: s.pid, count: s.count } : null));
    }
    return out;
  }

  restore(data) {
    if (!data) return;
    for (const [id, slots] of Object.entries(data)) {
      const shelf = this.shelves.get(id);
      if (!shelf || !Array.isArray(slots)) continue;
      for (let i = 0; i < shelf.slots.length; i++) {
        const v = slots[i];
        shelf.slots[i] = v && v.pid && v.count > 0 ? { pid: v.pid, count: Math.min(CONFIG.SLOT_CAP, v.count | 0) } : null;
      }
    }
  }

  reset() {
    for (const shelf of this.shelves.values()) shelf.slots.fill(null);
  }
}
