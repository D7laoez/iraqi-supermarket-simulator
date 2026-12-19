import { CONFIG } from '../core/config.js';

// LocalStorage save/load with a versioned schema.
export class SaveSystem {
  constructor() {
    this.key = CONFIG.SAVE_KEY;
  }

  hasSave() {
    try {
      return !!localStorage.getItem(this.key);
    } catch {
      return false;
    }
  }

  read() {
    try {
      const raw = localStorage.getItem(this.key);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || data.version !== CONFIG.SAVE_VERSION) return null;
      if (!Number.isFinite(data.balance) && !data.economy) return null;
      return data;
    } catch {
      return null;
    }
  }

  write(data) {
    try {
      const payload = { ...data, version: CONFIG.SAVE_VERSION, savedAt: Date.now() };
      localStorage.setItem(this.key, JSON.stringify(payload));
      return true;
    } catch (err) {
      console.warn('[Save] write failed', err);
      return false;
    }
  }

  clear() {
    try {
      localStorage.removeItem(this.key);
    } catch {
      /* ignore */
    }
  }

  peekMeta() {
    const data = this.read();
    if (!data) return null;
    return {
      day: data.dayCycle?.day ?? 1,
      balance: data.economy?.balance ?? 0,
      savedAt: data.savedAt ?? 0
    };
  }
}
