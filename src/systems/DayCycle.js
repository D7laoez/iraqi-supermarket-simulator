import { CONFIG } from '../core/config.js';

// Work-day clock: 08:00 -> 22:00, then 'closing' until the player starts the next day.
export class DayCycle {
  constructor(bus) {
    this.bus = bus;
    this.reset();
  }

  reset() {
    this.day = 1;
    this.minutes = CONFIG.DAY_START_MIN;
    this.phase = 'open';
    this.speed = CONFIG.MINUTES_PER_SECOND;
  }

  get hour() {
    return this.minutes / 60;
  }

  get isOpen() {
    return this.phase === 'open';
  }

  get timeString() {
    const h24 = Math.floor(this.minutes / 60);
    const m = Math.floor(this.minutes % 60);
    const h12 = ((h24 + 11) % 12) + 1;
    const suffix = h24 >= 12 ? 'م' : 'ص';
    return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
  }

  update(dt) {
    if (this.phase !== 'open') return;
    const prev = this.minutes;
    this.minutes = Math.min(CONFIG.DAY_END_MIN, this.minutes + dt * this.speed);
    if (Math.floor(prev / 30) !== Math.floor(this.minutes / 30)) {
      this.bus?.emit('time:halfhour', this.minutes);
    }
    if (this.minutes >= CONFIG.DAY_END_MIN) {
      this.phase = 'closing';
      this.bus?.emit('day:closing');
    }
  }

  // Player chooses to close early via the wall panel or pause menu.
  closeNow() {
    if (this.phase !== 'open') return false;
    this.phase = 'closing';
    this.bus?.emit('day:closing');
    return true;
  }

  nextDay() {
    this.day += 1;
    this.minutes = CONFIG.DAY_START_MIN;
    this.phase = 'open';
    this.bus?.emit('day:started', this.day);
  }

  snapshot() {
    return { day: this.day, minutes: this.minutes, phase: this.phase };
  }

  restore(data) {
    if (!data) return;
    this.day = Number.isFinite(data.day) && data.day > 0 ? Math.floor(data.day) : 1;
    this.minutes = Number.isFinite(data.minutes) ? Math.min(CONFIG.DAY_END_MIN, Math.max(CONFIG.DAY_START_MIN, data.minutes)) : CONFIG.DAY_START_MIN;
    this.phase = data.phase === 'closing' ? 'closing' : 'open';
  }
}
