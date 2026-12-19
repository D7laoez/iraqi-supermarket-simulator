// Checkout sessions: the player scans lines manually via the register overlay, or a hired
// cashier processes the queue automatically.
export class Cashier {
  constructor(bus, economy, inventory, upgrades) {
    this.bus = bus;
    this.economy = economy;
    this.inventory = inventory;
    this.upgrades = upgrades;
    this.session = null;
    this.autoActive = null;
    this.autoTimer = 0;
    this.autoLines = 0;
    this.autoTotal = 0;
    this.autoCount = 0;
  }

  reset() {
    this.session = null;
    this.autoActive = null;
    this.autoTimer = 0;
    this.autoLines = 0;
    this.autoTotal = 0;
    this.autoCount = 0;
  }

  isBusy() {
    return !!this.session;
  }

  startSession(customer) {
    if (this.session || !customer || !customer.cart.length) return null;
    const lines = customer.cart.map((it) => ({ pid: it.pid, qty: 1, price: it.price, scanned: false }));
    const total = lines.reduce((a, l) => a + l.price * l.qty, 0);
    this.session = {
      customer,
      customerName: customer.name,
      lines,
      scanIdx: 0,
      total,
      scannedTotal: 0,
      scannedCount: 0,
      itemCount: lines.reduce((a, l) => a + l.qty, 0)
    };
    this.bus.emit('cashier:changed');
    return this.session;
  }

  scanNext() {
    const s = this.session;
    if (!s || s.scanIdx >= s.lines.length) return null;
    const line = s.lines[s.scanIdx];
    line.scanned = true;
    s.scanIdx++;
    s.scannedTotal += line.price * line.qty;
    s.scannedCount += line.qty;
    this.bus.emit('cashier:changed');
    return line;
  }

  allScanned() {
    return !!this.session && this.session.scanIdx >= this.session.lines.length;
  }

  finish() {
    const s = this.session;
    if (!s || !this.allScanned()) return null;
    const total = s.total;
    this.economy.addRevenue(total, 'sales');
    this.economy.recordSale(total, s.scannedCount, s.lines.map((l) => ({ pid: l.pid, qty: l.qty })));
    const result = { total, customer: s.customer, customerName: s.customerName, items: s.scannedCount };
    this.session = null;
    this.bus.emit('sale', { customerName: result.customerName, total, items: result.items });
    this.bus.emit('cashier:changed');
    return result;
  }

  cancel() {
    if (!this.session) return;
    this.session = null;
    this.bus.emit('cashier:changed');
  }

  scanInterval() {
    return this.upgrades.has('fast_checkout') ? 0.22 : 0.45;
  }

  // Auto cashier processes the front customer of the queue when the upgrade is owned.
  updateAuto(dt, manager) {
    if (!this.upgrades.has('cashier') || this.session) return;
    const front = manager.frontCustomer();
    if (!front || front.cart.length === 0) {
      this.autoActive = null;
      return;
    }
    if (this.autoActive !== front) {
      this.autoActive = front;
      this.autoTimer = 0.7;
      this.autoLines = 0;
      this.autoTotal = 0;
      this.autoCount = 0;
      return;
    }
    this.autoTimer -= dt;
    if (this.autoTimer > 0) return;
    if (this.autoLines < front.cart.length) {
      const line = front.cart[this.autoLines];
      this.autoTotal += line.price;
      this.autoCount += 1;
      this.autoLines += 1;
      this.autoTimer = this.scanInterval();
      this.bus.emit('cashier:scan', { pid: line.pid, auto: true });
      if (this.autoLines >= front.cart.length) this.autoTimer = 0.45;
    } else {
      const total = this.autoTotal;
      const count = this.autoCount;
      const name = front.name;
      this.autoActive = null;
      this.autoTimer = 0;
      this.economy.addRevenue(total, 'sales');
      this.economy.recordSale(total, count, front.cart.map((c) => ({ pid: c.pid, qty: 1 })));
      this.bus.emit('sale', { customerName: name, total, items: count, auto: true });
      this.bus.emit('cashier:paid', { total, auto: true });
      manager.onPaid(front);
    }
  }
}
