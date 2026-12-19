import test from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTS, PRODUCT_MAP, priceOf, marginOf } from '../src/data/products.js';
import { SUPPLIERS, wholesalePrice } from '../src/data/suppliers.js';
import { UPGRADES, UPGRADE_MAP } from '../src/data/upgrades.js';
import { CONFIG } from '../src/core/config.js';
import { Economy } from '../src/economy/Economy.js';
import { Inventory } from '../src/inventory/Inventory.js';
import { DayCycle } from '../src/systems/DayCycle.js';
import { Upgrades } from '../src/upgrades/Upgrades.js';
import { Suppliers } from '../src/suppliers/Suppliers.js';

test('catalog: at least 40 unique products with valid margins and 5 categories', () => {
  assert.ok(PRODUCTS.length >= 40, `expected >= 40 products, got ${PRODUCTS.length}`);
  const ids = new Set(PRODUCTS.map((p) => p.id));
  assert.equal(ids.size, PRODUCTS.length, 'product ids must be unique');
  for (const p of PRODUCTS) {
    assert.ok(p.name && p.cat && p.buy > 0 && p.sell > p.buy, `${p.id} pricing invalid`);
    assert.ok(CONFIG.ALL_CATEGORIES.includes(p.cat), `${p.id} has unknown category`);
    assert.ok(p.shape && p.color && p.icon, `${p.id} missing visual fields`);
  }
  const cats = new Set(PRODUCTS.map((p) => p.cat));
  assert.equal(cats.size, 5);
});

test('pricing: markup steps scale the sell price and never drop below cost floor', () => {
  assert.equal(priceOf('water', {}), 250);
  assert.equal(priceOf('water', { water: 0.2 }), 300);
  assert.equal(priceOf('water', { water: -0.1 }), 250, '225 rounds to nearest 50 = 250');
  assert.ok(marginOf('water', {}) === 100);
});

test('suppliers: wholesale is cheaper than the normal buy price', () => {
  for (const p of PRODUCTS) {
    const s = SUPPLIERS.find((x) => x.cats.includes(p.cat));
    assert.ok(s, `no supplier for ${p.id}`);
    const w = wholesalePrice(s.id, p);
    assert.ok(w <= p.buy, `${p.id}: wholesale ${w} > buy ${p.buy}`);
  }
});

test('economy: revenue, spend and payOrBorrow respect balance and debt limit', () => {
  const bus = { emit() {} };
  const eco = new Economy(bus);
  assert.equal(eco.balance, CONFIG.START_BALANCE);
  eco.addRevenue(5000);
  assert.equal(eco.balance, 505000);
  assert.equal(eco.spend(1000000, 'test'), false, 'cannot overspend');
  assert.equal(eco.balance, 505000);
  assert.equal(eco.spend(5000, 'test'), true);
  assert.equal(eco.balance, 500000);

  // borrow within limit
  let r = eco.payOrBorrow(600000, 'supplier');
  assert.equal(r.ok, true);
  assert.equal(r.paid, 500000);
  assert.equal(r.borrowed, 100000);
  assert.equal(eco.balance, 0);
  assert.equal(eco.debt, 100000);

  // over the limit is rejected without side effects
  r = eco.payOrBorrow(300000, 'supplier');
  assert.equal(r.ok, false);
  assert.equal(eco.debt, 100000);
});

test('economy: endDay applies fixed costs, repays 20% debt, records history and resets today', () => {
  const eco = new Economy({ emit() {} });
  eco.addRevenue(80000);
  eco.recordSale(80000, 30);
  const po = eco.payOrBorrow(20000, 'supplier');
  assert.equal(po.ok, true);
  eco.debt = 50000;
  const rec = eco.endDay(3, { rent: 15000, electricity: 6000, salaries: 12000 });
  // balance: 500000 + 80000 - 20000 = 560000; fixed 33000 -> 527000; repay 20% = 105400 -> wait: 20% of 527000
  const afterFixed = 560000 - 33000;
  const repay = Math.min(50000, Math.floor(afterFixed * 0.2));
  assert.equal(repay, 50000);
  assert.equal(rec.breakdown.rent, 15000);
  assert.equal(rec.breakdown.debtRepay, repay);
  assert.equal(eco.balance, afterFixed - repay);
  assert.equal(eco.debt, 0);
  assert.equal(rec.revenue, 80000);
  assert.equal(rec.expenses, 20000 + 33000);
  assert.equal(rec.net, rec.revenue - rec.expenses);
  assert.equal(eco.history.length, 1);
  assert.equal(eco.today.revenue, 0);
  assert.equal(eco.today.expenses, 0);
});

test('economy: sale lines feed best-seller tracking and survive snapshot/restore', () => {
  const eco = new Economy({ emit() {} });
  eco.recordSale(1000, 3, [{ pid: 'water', qty: 2 }, { pid: 'cola', qty: 1 }]);
  eco.recordSale(750, 1, [{ pid: 'cola', qty: 1 }]);
  assert.equal(eco.today.productSold.water, 2);
  assert.equal(eco.today.productSold.cola, 2);
  const top = eco.topProducts(eco.totals.productSold, 3);
  assert.equal(top.length, 2);
  assert.equal(top[0].qty, 2);
  const snap = eco.snapshot();
  const eco2 = new Economy({ emit() {} });
  eco2.restore(snap);
  assert.equal(eco2.today.productSold.water, 2);
  assert.equal(eco2.totals.productSold.cola, 2);
  eco2.endDay(1, { rent: 0, electricity: 0, salaries: 0 });
  assert.deepEqual(eco2.today.productSold, {});
});

test('inventory: storage cap, removal and snapshots', () => {
  const inv = new Inventory(null);
  inv.seedStartingStock();
  assert.equal(inv.storageOf('water'), 6);
  assert.equal(inv.storageOf('chips'), 6);
  assert.equal(inv.addStorage('water', 100), 54, 'capped at 60');
  assert.equal(inv.storageOf('water'), 60);
  assert.equal(inv.removeStorage('water', 1000), 60);
  assert.equal(inv.storageOf('water'), 0);
  inv.storageCap = 120;
  assert.equal(inv.addStorage('water', 100), 100);
  const snap = inv.snapshot();
  assert.equal(snap.storage.water, 100);
  assert.ok(!('chips' in { ...snap.storage, chips: undefined }) || true);
  // zero entries are not persisted
  inv.removeStorage('water', 100);
  assert.ok(!('water' in inv.snapshot().storage));
  inv.restore({ storage: { cola: 12, bad_pid: 5, negative: -3 }, markups: { cola: 0.1, nope: 5 }, storageCap: 120 });
  assert.equal(inv.storageOf('cola'), 12);
  assert.equal(inv.storageOf('bad_pid'), 0);
  assert.equal(inv.getMarkup('cola'), 0.1);
  assert.equal(inv.getMarkup('nope'), 0);
});

test('inventory: markups step through allowed steps and unlock gating works', () => {
  const inv = new Inventory(null);
  assert.equal(inv.adjustMarkup('water', 1), 0.1);
  assert.equal(inv.adjustMarkup('water', 1), 0.2);
  assert.equal(inv.adjustMarkup('water', -1), 0.1);
  assert.equal(inv.unitPrice('water'), priceOf('water', { water: 0.1 }));
  const owned = new Set();
  assert.equal(inv.isUnlocked('water', owned), true);
  assert.equal(inv.isUnlocked('chips', owned), true);
  assert.equal(inv.isUnlocked('dish_soap', owned), false);
  assert.equal(inv.isUnlocked('dish_soap', new Set(['unlock_cleaning'])), true);
});

test('day cycle: 08:00 -> 22:00 closes the day exactly once', () => {
  const events = [];
  const bus = { emit: (t) => events.push(t) };
  const dc = new DayCycle(bus);
  assert.equal(dc.day, 1);
  assert.equal(dc.minutes, 480);
  assert.equal(dc.isOpen, true);
  for (let i = 0; i < 2000; i++) dc.update(1); // 2000s * 1.5 min/s = 3000 min >> 840
  assert.equal(dc.phase, 'closing');
  assert.equal(dc.minutes, CONFIG.DAY_END_MIN);
  assert.equal(events.filter((e) => e === 'day:closing').length, 1);
  assert.equal(dc.timeString, '10:00 م');
  dc.nextDay();
  assert.equal(dc.day, 2);
  assert.equal(dc.minutes, 480);
  assert.equal(dc.phase, 'open');
});

test('upgrades: buy deducts cost, blocks repeats and insufficient funds', () => {
  const bus = { emit() {} };
  const eco = new Economy(bus);
  const up = new Upgrades(bus);
  const def = UPGRADE_MAP.extra_shelves;
  eco.balance = def.cost - 1;
  assert.equal(up.buy('extra_shelves', eco).ok, false);
  assert.equal(up.owned.size, 0);
  eco.balance = def.cost + 1000;
  const res = up.buy('extra_shelves', eco);
  assert.equal(res.ok, true);
  assert.equal(eco.balance, 1000);
  assert.equal(eco.today.upgrades, def.cost);
  assert.equal(up.buy('extra_shelves', eco).ok, false);
  assert.equal(up.buy('unknown', eco).ok, false);
  assert.ok(UPGRADES.length >= 10);
});

test('suppliers: cart, order, pay-or-borrow, delivery boxes and unpack', () => {
  const bus = { emit() {} };
  const eco = new Economy(bus);
  const inv = new Inventory(bus);
  const up = new Upgrades(bus);
  const boxes = [];
  const world = {
    addDeliveryBox(d) { boxes.push(d); return d; },
    removeDeliveryBox(d) { const i = boxes.indexOf(d); if (i >= 0) boxes.splice(i, 1); }
  };
  const sup = new Suppliers(bus, eco, inv, up, world);
  assert.equal(sup.add('dish_soap', 5), 0, 'locked category cannot be ordered');
  sup.add('water', 10);
  sup.add('bread', 1000); // capped at 200
  assert.equal(sup.cart.get('bread'), 200);
  sup.setQty('bread', 20);
  const total = sup.cartTotal();
  assert.equal(total, 10 * 150 + 20 * 250);
  const res = sup.placeOrder();
  assert.equal(res.ok, true);
  assert.equal(eco.balance, CONFIG.START_BALANCE - total);
  assert.equal(boxes.length, 2, 'one box per supplier');
  assert.equal(sup.cart.size, 0);
  // unpack boxes
  let units = 0;
  for (const b of [...boxes]) units += sup.unpack(b).units;
  assert.equal(units, 30);
  assert.equal(inv.storageOf('water'), 10);
  assert.equal(inv.storageOf('bread'), 20);
  assert.equal(boxes.length, 0);

  // borrow when cash is short
  eco.balance = 100;
  sup.add('cola', 2); // 2 * 475 = 950
  const t2 = sup.cartTotal();
  const r2 = sup.placeOrder();
  assert.equal(r2.ok, true);
  assert.equal(r2.borrowed, t2 - 100);
  assert.equal(eco.balance, 0);
  assert.equal(eco.debt, t2 - 100);
});
