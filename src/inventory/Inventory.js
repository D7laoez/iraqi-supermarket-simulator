import { CONFIG } from '../core/config.js';
import { PRODUCTS, PRODUCT_MAP, priceOf } from '../data/products.js';

// Single source of truth for stock: backroom storage, shelf slots (via ShelfManager),
// and per-product price markups.
export class Inventory {
  constructor(bus) {
    this.bus = bus;
    this.storage = {};
    this.markups = {};
    this.shelfManager = null;
    this.storageCap = CONFIG.STORAGE_CAP;
  }

  attachShelves(shelfManager) {
    this.shelfManager = shelfManager;
  }

  reset() {
    this.storage = {};
    this.markups = {};
    this.storageCap = CONFIG.STORAGE_CAP;
    this.shelfManager?.reset();
    this._changed();
  }

  _changed() {
    this.bus?.emit('inventory:changed');
  }

  storageOf(pid) {
    return this.storage[pid] || 0;
  }

  addStorage(pid, n, silent = false) {
    if (n <= 0) return 0;
    const cur = this.storageOf(pid);
    const next = Math.min(this.storageCap, cur + n);
    this.storage[pid] = next;
    const added = next - cur;
    if (!silent && added !== n) {
      this.bus?.emit('toast', { msg: `المخزن ممتلئ — السعة ${this.storageCap}`, type: 'warn' });
    }
    if (added > 0 && !silent) this._changed();
    return added;
  }

  removeStorage(pid, n) {
    const cur = this.storageOf(pid);
    const removed = Math.min(cur, n);
    this.storage[pid] = cur - removed;
    if (removed > 0) this._changed();
    return removed;
  }

  shelfOf(pid) {
    return this.shelfManager ? this.shelfManager.totalOf(pid) : 0;
  }

  totalOf(pid) {
    return this.storageOf(pid) + this.shelfOf(pid);
  }

  totalStorage() {
    return Object.values(this.storage).reduce((a, b) => a + b, 0);
  }

  totalShelf() {
    return this.shelfManager ? this.shelfManager.totalUnits() : 0;
  }

  // Stock at cost, used for reports.
  stockValue() {
    let v = 0;
    for (const p of PRODUCTS) v += (this.storageOf(p.id) + this.shelfOf(p.id)) * p.buy;
    return v;
  }

  unitPrice(pid) {
    return priceOf(pid, this.markups);
  }

  getMarkup(pid) {
    return this.markups[pid] ?? 0;
  }

  // Step the markup up/down through CONFIG.PRICE_MARKUPS.
  adjustMarkup(pid, dir) {
    const list = CONFIG.PRICE_MARKUPS;
    let idx = list.indexOf(this.getMarkup(pid));
    if (idx < 0) idx = 1;
    idx = Math.max(0, Math.min(list.length - 1, idx + dir));
    this.markups[pid] = list[idx];
    this._changed();
    return list[idx];
  }

  isUnlocked(pid, owned) {
    const p = PRODUCT_MAP[pid];
    if (!p) return false;
    if (CONFIG.START_CATEGORIES.includes(p.cat)) return true;
    return owned.has(`unlock_${p.cat}`);
  }

  snapshot() {
    const storage = {};
    for (const [pid, n] of Object.entries(this.storage)) if (n > 0) storage[pid] = n;
    return {
      storage,
      markups: { ...this.markups },
      storageCap: this.storageCap,
      shelves: this.shelfManager ? this.shelfManager.snapshot() : {}
    };
  }

  restore(data) {
    if (!data) return;
    this.storage = {};
    for (const [pid, n] of Object.entries(data.storage || {})) {
      if (PRODUCT_MAP[pid] && Number.isFinite(n) && n > 0) this.storage[pid] = Math.floor(n);
    }
    this.markups = {};
    for (const [pid, m] of Object.entries(data.markups || {})) {
      if (PRODUCT_MAP[pid] && Number.isFinite(m)) this.markups[pid] = m;
    }
    this.storageCap = data.storageCap || CONFIG.STORAGE_CAP;
    this.shelfManager?.restore(data.shelves);
    this._changed();
  }

  // Opening stock for a new game: a few units of each initially unlocked product.
  seedStartingStock() {
    this.storage = {};
    for (const p of PRODUCTS) {
      if (CONFIG.START_CATEGORIES.includes(p.cat)) this.storage[p.id] = 6;
    }
    this._changed();
  }
}
