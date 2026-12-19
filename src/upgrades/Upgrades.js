import { UPGRADE_MAP } from '../data/upgrades.js';

export class Upgrades {
  constructor(bus) {
    this.bus = bus;
    this.owned = new Set();
  }

  reset() {
    this.owned.clear();
  }

  has(id) {
    return this.owned.has(id);
  }

  canBuy(id, economy) {
    const def = UPGRADE_MAP[id];
    if (!def) return { ok: false, reason: 'ترقية غير معروفة' };
    if (this.owned.has(id)) return { ok: false, reason: 'تم شراؤها مسبقاً' };
    if (economy.balance < def.cost) return { ok: false, reason: 'الرصيد غير كافٍ' };
    return { ok: true };
  }

  buy(id, economy) {
    const check = this.canBuy(id, economy);
    if (!check.ok) return check;
    const def = UPGRADE_MAP[id];
    economy.balance -= def.cost;
    economy.today.expenses += def.cost;
    economy.today.upgrades += def.cost;
    economy.totals.expenses += def.cost;
    economy.emit();
    this.owned.add(id);
    this.bus?.emit('upgrade:purchased', id);
    return { ok: true, def };
  }

  snapshot() {
    return [...this.owned];
  }

  restore(list) {
    this.owned = new Set(Array.isArray(list) ? list.filter((id) => UPGRADE_MAP[id]) : []);
  }
}
