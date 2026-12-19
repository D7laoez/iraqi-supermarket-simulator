import { PRODUCT_MAP } from '../data/products.js';
import { SUPPLIERS, SUPPLIER_MAP, wholesalePrice, suppliersForCategory } from '../data/suppliers.js';

// Supplier ordering: cart -> pay (or borrow) -> delivery boxes in the receiving area.
export class Suppliers {
  constructor(bus, economy, inventory, upgrades, world) {
    this.bus = bus;
    this.economy = economy;
    this.inventory = inventory;
    this.upgrades = upgrades;
    this.world = world;
    this.cart = new Map(); // pid -> qty
    this.orderSeq = 0;
  }

  reset() {
    this.cart.clear();
    this.orderSeq = 0;
  }

  isAvailable(pid) {
    return this.inventory.isUnlocked(pid, this.upgrades.owned);
  }

  supplierFor(pid) {
    const p = PRODUCT_MAP[pid];
    if (!p) return null;
    return suppliersForCategory(p.cat)[0] || SUPPLIERS[0];
  }

  wholesale(pid) {
    const s = this.supplierFor(pid);
    return wholesalePrice(s.id, PRODUCT_MAP[pid]);
  }

  add(pid, delta) {
    if (!this.isAvailable(pid)) return 0;
    const next = Math.max(0, Math.min(200, (this.cart.get(pid) || 0) + delta));
    if (next <= 0) this.cart.delete(pid);
    else this.cart.set(pid, next);
    this.bus?.emit('cart:changed');
    return next;
  }

  setQty(pid, qty) {
    const next = Math.max(0, Math.min(200, Math.floor(qty || 0)));
    if (!this.isAvailable(pid)) return 0;
    if (next <= 0) this.cart.delete(pid);
    else this.cart.set(pid, next);
    this.bus?.emit('cart:changed');
    return next;
  }

  clearCart() {
    this.cart.clear();
    this.bus?.emit('cart:changed');
  }

  cartItems() {
    return [...this.cart.entries()].map(([pid, qty]) => ({ pid, qty, unit: this.wholesale(pid), total: this.wholesale(pid) * qty }));
  }

  cartTotal() {
    let total = 0;
    for (const [pid, qty] of this.cart) total += this.wholesale(pid) * qty;
    return total;
  }

  placeOrder() {
    if (this.cart.size === 0) return { ok: false, reason: 'السلة فارغة' };
    const total = this.cartTotal();
    const pay = this.economy.payOrBorrow(total, 'supplier');
    if (!pay.ok) return { ok: false, reason: pay.reason };
    // Group by supplier
    const groups = new Map();
    for (const [pid, qty] of this.cart) {
      const s = this.supplierFor(pid);
      if (!groups.has(s.id)) groups.set(s.id, { supplier: s, items: [] });
      groups.get(s.id).items.push({ pid, qty });
    }
    const deliveries = [];
    for (const [sid, g] of groups) {
      this.orderSeq += 1;
      const delivery = {
        key: `ord${this.orderSeq}_${sid}`,
        supplierId: sid,
        name: g.supplier.name,
        color: g.supplier.color,
        items: g.items
      };
      this.world.addDeliveryBox(delivery);
      deliveries.push(delivery);
    }
    this.cart.clear();
    this.bus?.emit('cart:changed');
    this.bus?.emit('order:placed', { total, deliveries, borrowed: pay.borrowed });
    return { ok: true, total, deliveries, borrowed: pay.borrowed };
  }

  // Called when the player opens a delivery box: stock goes to backroom storage.
  unpack(box) {
    let units = 0;
    let lost = 0;
    for (const it of box.items) {
      const added = this.inventory.addStorage(it.pid, it.qty);
      units += added;
      lost += it.qty - added;
    }
    this.world.removeDeliveryBox(box);
    this.bus?.emit('delivery:unpacked', { supplierId: box.supplierId, units, lost });
    return { units, lost };
  }

  supplierById(id) {
    return SUPPLIER_MAP[id] || null;
  }
}
