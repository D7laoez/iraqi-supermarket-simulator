import { CONFIG } from '../core/config.js';

// Money. Cash-basis accounting: revenue from sales, expenses = purchases + fixed daily costs.
export class Economy {
  constructor(bus) {
    this.bus = bus;
    this.reset();
  }

  reset() {
    this.balance = CONFIG.START_BALANCE;
    this.debt = 0;
    this.today = this._emptyToday();
    this.history = [];
    this.totals = { revenue: 0, expenses: 0, items: 0, sales: 0 };
    this.emit();
  }

  _emptyToday() {
    return { revenue: 0, expenses: 0, items: 0, sales: 0, supplier: 0, upgrades: 0, other: 0 };
  }

  emit() {
    this.bus?.emit('economy:changed');
  }

  addRevenue(amount, reason = 'sales') {
    if (amount <= 0) return;
    this.balance += amount;
    this.today.revenue += amount;
    this.totals.revenue += amount;
    this.emit();
  }

  // Spend from balance only. Returns true when paid.
  spend(amount, reason = 'other') {
    if (amount <= 0) return true;
    if (this.balance < amount) return false;
    this.balance -= amount;
    this.today.expenses += amount;
    this.today.other += amount;
    this.totals.expenses += amount;
    this.emit();
    return true;
  }

  // Supplier order: pay what we can, borrow the rest up to the debt limit.
  payOrBorrow(amount, reason = 'supplier') {
    if (amount <= 0) return { ok: true, paid: 0, borrowed: 0 };
    const room = CONFIG.DEBT_LIMIT - this.debt;
    const short = Math.max(0, amount - Math.max(0, this.balance));
    if (short > room) return { ok: false, reason: `تجاوزت سقف الدين (${CONFIG.DEBT_LIMIT.toLocaleString('en-US')} د.ع)`, paid: 0, borrowed: 0 };
    const paid = Math.min(Math.max(0, this.balance), amount);
    const borrowed = amount - paid;
    this.balance -= paid;
    this.debt += borrowed;
    this.today.expenses += amount;
    this.today.supplier += amount;
    this.totals.expenses += amount;
    this.emit();
    return { ok: true, paid, borrowed };
  }

  recordSale(total, items) {
    this.today.items += items;
    this.today.sales += 1;
    this.totals.items += items;
    this.totals.sales += 1;
  }

  // Close the day: apply fixed costs and mandatory debt repayment, push history record.
  endDay(day, { rent, electricity, salaries }) {
    const fixed = (rent || 0) + (electricity || 0) + (salaries || 0);
    this.balance -= fixed;
    this.today.expenses += fixed;
    this.totals.expenses += fixed;
    let repay = 0;
    if (this.debt > 0 && this.balance > 0) {
      repay = Math.min(this.debt, Math.floor(this.balance * CONFIG.DEBT_REPAY_RATE));
      this.balance -= repay;
      this.debt -= repay;
    }
    const record = {
      day,
      revenue: this.today.revenue,
      expenses: this.today.expenses,
      net: this.today.revenue - this.today.expenses,
      items: this.today.items,
      sales: this.today.sales,
      balance: this.balance,
      debt: this.debt,
      breakdown: {
        supplier: this.today.supplier,
        upgrades: this.today.upgrades,
        other: Math.max(0, this.today.other - this.today.upgrades),
        rent: rent || 0,
        electricity: electricity || 0,
        salaries: salaries || 0,
        debtRepay: repay
      }
    };
    this.history.push(record);
    this.today = this._emptyToday();
    this.emit();
    return record;
  }

  snapshot() {
    return {
      balance: this.balance,
      debt: this.debt,
      today: { ...this.today },
      history: this.history.map((h) => ({ ...h, breakdown: { ...h.breakdown } })),
      totals: { ...this.totals }
    };
  }

  restore(data) {
    if (!data) return;
    this.balance = Number.isFinite(data.balance) ? data.balance : CONFIG.START_BALANCE;
    this.debt = Number.isFinite(data.debt) ? data.debt : 0;
    this.today = { ...this._emptyToday(), ...(data.today || {}) };
    this.history = Array.isArray(data.history) ? data.history.map((h) => ({ ...h, breakdown: { ...(h.breakdown || {}) } })) : [];
    this.totals = { ...this.totals, ...(data.totals || {}) };
    this.emit();
  }
}
