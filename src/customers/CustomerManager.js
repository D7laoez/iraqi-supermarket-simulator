import { CONFIG } from '../core/config.js';
import { PRODUCTS, PRODUCT_MAP } from '../data/products.js';
import { SHELF_APPROACH } from '../inventory/ShelfManager.js';
import { CUSTOMER_NAMES, COMPLAINTS_PRICE, COMPLAINTS_WAIT } from '../data/names.js';
import { Customer } from './Customer.js';
import { makeLook } from './avatar.js';

// Spawns customers, routes them through the shelf graph, manages the checkout queue.
export class CustomerManager {
  constructor({ bus, world, inventory, economy, upgrades, graph }) {
    this.bus = bus;
    this.world = world;
    this.inventory = inventory;
    this.economy = economy;
    this.upgrades = upgrades;
    this.graph = graph;
    this.shelfManager = world.shelves;
    this.list = [];
    this.queue = [];
    this.spawnTimer = 4;
    this.nextId = 1;
    this.spawnEnabled = true;
    this.stats = { served: 0, angry: 0, missed: 0 };
  }

  reset() {
    for (const c of [...this.list]) {
      c.dispose();
    }
    this.list = [];
    this.queue = [];
    this.spawnTimer = 4;
    this.nextId = 1;
    this.spawnEnabled = true;
    this.stats = { served: 0, angry: 0, missed: 0 };
  }

  maxActive() {
    return 3 + (this.upgrades.has('store_expand') ? 2 : 0);
  }

  spawnInterval() {
    let base = 15;
    if (this.upgrades.has('store_expand')) base -= 3;
    if (this.upgrades.has('decor')) base -= 1;
    return Math.max(7, base) * (0.75 + Math.random() * 0.5);
  }

  update(dt, dayCycle) {
    if (dayCycle.isOpen && this.spawnEnabled) {
      const hour = dayCycle.hour;
      if (hour >= 9 && hour < 21.4) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawnTimer = this.spawnInterval();
          if (this.list.length < this.maxActive() && this.queue.length < 4) this.spawn();
        }
      }
    }
    for (const c of [...this.list]) {
      c.update(dt);
    }
  }

  unlockedCategories() {
    return CONFIG.ALL_CATEGORIES.filter((cat) => CONFIG.START_CATEGORIES.includes(cat) || this.upgrades.has(`unlock_${cat}`));
  }

  shelvesInStock() {
    const pids = new Set();
    for (const shelf of this.shelfManager.list()) {
      for (const slot of shelf.slots) {
        if (slot && slot.count > 0) pids.add(slot.pid);
      }
    }
    return pids;
  }

  buildShoppingList(count = 1 + Math.floor(Math.random() * 4)) {
    const unlocked = this.unlockedCategories();
    const inStock = this.shelvesInStock();
    const pool = PRODUCTS.filter((p) => unlocked.includes(p.cat) && inStock.has(p.id));
    if (pool.length === 0) return null;
    const list = [];
    const chosen = new Set();
    for (let i = 0; i < count; i++) {
      const candidates = pool.filter((p) => !chosen.has(p.id));
      if (candidates.length === 0) break;
      const p = candidates[Math.floor(Math.random() * candidates.length)];
      chosen.add(p.id);
      list.push({ pid: p.id });
    }
    return list;
  }

  spawn(opts = {}) {
    // Shopper archetypes: normal / family (trolley, big list) / impatient / kid
    let type = opts.type;
    if (!type) {
      const r = Math.random();
      type = r < 0.14 ? 'kid' : r < 0.42 ? 'family' : r < 0.6 ? 'impatient' : 'normal';
    }
    const wantCount = type === 'family' ? 3 + Math.floor(Math.random() * 4) : type === 'kid' ? 1 + Math.floor(Math.random() * 2) : 1 + Math.floor(Math.random() * 4);
    const list = opts.list || this.buildShoppingList(wantCount);
    if (!list || list.length === 0) return null;
    const id = this.nextId++;
    const baseName = CUSTOMER_NAMES[Math.floor(Math.random() * CUSTOMER_NAMES.length)];
    const name = opts.name || (type === 'kid' ? `طفل ${baseName.split(' ')[0]}` : type === 'family' ? `عائلة ${baseName}` : baseName);
    let budget = opts.budget;
    if (budget === undefined) {
      if (type === 'family') budget = 12000 + Math.floor(Math.random() * 24000);
      else if (type === 'kid') budget = 1500 + Math.floor(Math.random() * 2500);
      else budget = 3500 + Math.floor(Math.random() * 18000);
    }
    const look = opts.look || makeLook(Math.random, type === 'kid' ? 'kid' : null);
    const hasCart = opts.hasCart ?? (type === 'family' || list.length >= 4);
    const c = new Customer(this, {
      id, name, budget, list, type, look, hasCart,
      speed: type === 'impatient' ? 1.45 : type === 'kid' ? 1.25 : type === 'family' ? 1.0 : 1.15,
      patienceMul: type === 'impatient' ? 0.6 : 1
    });
    c.pos.set(0, 0, 2.6);
    c.goToNode('E2', 'toShelf'); // will be redirected once inside
    // Redirect to the first shelf target immediately so the path is E0 -> ... -> shelf node
    c.arrived = false;
    c.arriveHandled = false;
    this.list.push(c);
    this.bus.emit('customer:enter', { id, type });
    this.pickNext(c, true);
    return c;
  }

  // Choose the next item from the customer's list and route them to a shelf with stock.
  pickNext(c, initial = false) {
    while (c.list.length > 0) {
      const item = c.list.shift();
      const product = PRODUCT_MAP[item.pid];
      if (!product) continue;
      const price = this.inventory.unitPrice(item.pid);
      const fair = product.sell;
      if (price > fair * CONFIG.FAIR_PRICE_TOLERANCE) {
        this.complain(c, COMPLAINTS_PRICE[Math.floor(Math.random() * COMPLAINTS_PRICE.length)], 'price');
        continue;
      }
      if (price > c.remainingBudget) continue;
      const hit = this.findShelfWithStock(item.pid);
      if (!hit) {
        this.stats.missed++;
        this._warnOutOfStock(product);
        continue;
      }
      const nodes = SHELF_APPROACH[hit.shelf.id] || ['F3'];
      const nodeId = nodes[0];
      c.current = { pid: item.pid, price, shelf: hit.shelf, slotIdx: hit.slotIdx };
      c.goToNode(nodeId, 'toShelf');
      return;
    }
    // Nothing left to buy
    if (c.cart.length > 0) {
      this.sendToQueue(c);
    } else {
      if (initial) {
        this.complain(c, 'المتجر فاضي!', 'price');
      }
      this.sendHome(c);
    }
  }

  // Warn the player (throttled per product) when a customer cannot find a product on the shelves.
  _warnOutOfStock(product) {
    if (!this._oosWarn) this._oosWarn = new Map();
    const now = performance.now();
    const last = this._oosWarn.get(product.id) || -1e9;
    if (now - last < 12000) return;
    this._oosWarn.set(product.id, now);
    const inStorage = this.inventory.storageOf(product.id);
    const msg = inStorage > 0
      ? `⚠️ ${product.icon} ${product.name} نافد من الرفوف — متوفر ${inStorage} في المخزن، أعد تعبئته`
      : `⚠️ ${product.icon} ${product.name} نافد من الرفوف والمخزن — اطلبه من المجهزين (B)`;
    this.bus.emit('toast', { msg, type: 'warn' });
  }

  findShelfWithStock(pid) {
    const product = PRODUCT_MAP[pid];
    const shelves = this.shelfManager.list();
    // Prefer shelves of the matching category, then any-category shelves, then everything.
    const ordered = [
      ...shelves.filter((s) => s.category === product.cat),
      ...shelves.filter((s) => s.category === 'any'),
      ...shelves.filter((s) => s.category !== product.cat && s.category !== 'any')
    ];
    for (const shelf of ordered) {
      if (!SHELF_APPROACH[shelf.id]) continue;
      for (let i = 0; i < shelf.slots.length; i++) {
        const slot = shelf.slots[i];
        if (slot && slot.pid === pid && slot.count > 0) return { shelf, slotIdx: i };
      }
    }
    return null;
  }

  sendToQueue(c) {
    if (this.queue.includes(c)) {
      this.assignQueue();
      return;
    }
    if (this.queue.length >= 4) {
      this.complain(c, 'الطابور طويل، أروح لمكان ثاني', 'wait');
      this.sendHome(c);
      return;
    }
    c.patience = 55 * (this.upgrades.has('decor') ? 1.2 : 1);
    c.waitTime = 0;
    this.queue.push(c);
    this.assignQueue();
  }

  assignQueue() {
    this.queue.forEach((c, i) => {
      const node = `Q${Math.min(i, 3)}`;
      if (c.queueNode !== node || c.queueIndex !== i) {
        c.queueIndex = i;
        c.queueNode = node;
        c.goToNode(node, 'toQueue');
      }
    });
  }

  // The customer currently standing at the register ready to pay.
  frontCustomer() {
    const c = this.queue[0];
    if (!c) return null;
    return c.queueNode === 'Q0' && c.arrived ? c : null;
  }

  onPaid(c) {
    const i = this.queue.indexOf(c);
    if (i >= 0) this.queue.splice(i, 1);
    c.queueIndex = -1;
    c.queueNode = null;
    c.cart = [];
    this.stats.served++;
    c.goToNode('E0', 'leave');
    this.assignQueue();
  }

  onPatienceOut(c) {
    this.complain(c, COMPLAINTS_WAIT[Math.floor(Math.random() * COMPLAINTS_WAIT.length)], 'wait');
    this.stats.angry++;
    this.sendHome(c);
  }

  sendHome(c) {
    const i = this.queue.indexOf(c);
    if (i >= 0) this.queue.splice(i, 1);
    c.queueIndex = -1;
    c.queueNode = null;
    c.cart = [];
    c.state = 'leave';
    c.goToNode('E0', 'leave');
    this.assignQueue();
  }

  complain(c, text, kind) {
    this.bus.emit('toast', { msg: `${c.name}: ${text}`, type: kind === 'price' ? 'warn' : 'danger' });
    this.bus.emit('customer:complain', { id: c.id, kind, text });
  }

  remove(c) {
    const i = this.list.indexOf(c);
    if (i >= 0) this.list.splice(i, 1);
    const qi = this.queue.indexOf(c);
    if (qi >= 0) {
      this.queue.splice(qi, 1);
      this.assignQueue();
    }
    c.dispose();
  }

  snapshotStats() {
    return { ...this.stats };
  }
}
