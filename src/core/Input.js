// Keyboard + mouse input mapped to named actions. Gameplay reads actions only.
const KEY_TO_ACTION = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  ShiftLeft: 'run',
  ShiftRight: 'run',
  KeyE: 'interact',
  Space: 'interact',
  Escape: 'pause',
  Tab: 'inventory',
  KeyB: 'suppliers',
  KeyU: 'upgrades',
  KeyR: 'reports',
  Enter: 'confirm',
  KeyQ: 'closePanel',
  NumpadEnter: 'confirm'
};

export class Input {
  constructor(target = window) {
    this.target = target;
    this.actions = new Map(); // action -> {down, pressedAt, heldSince}
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.locked = false;
    this.fallbackLook = false; // enabled when pointer lock is unavailable (headless / denied)
    this.enabled = false; // game only consumes mouse-look while playing
    this.onAction = null; // optional callback for edge actions
    this._onKeyDown = (e) => this._key(e, true);
    this._onKeyUp = (e) => this._key(e, false);
    this._onMouseMove = (e) => {
      if (!this.enabled) return;
      if (!this.locked && !this.fallbackLook) return;
      this.mouseDX += e.movementX || 0;
      this.mouseDY += e.movementY || 0;
    };
    this._onBlur = () => this.releaseAll();
    target.addEventListener('keydown', this._onKeyDown);
    target.addEventListener('keyup', this._onKeyUp);
    target.addEventListener('mousemove', this._onMouseMove);
    target.addEventListener('blur', this._onBlur);
  }

  _key(e, down) {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
      if (!['Escape', 'Tab'].includes(e.code)) return;
    }
    const action = KEY_TO_ACTION[e.code];
    if (!action) return;
    if (action === 'interact' || action === 'pause' || action === 'inventory') e.preventDefault();
    if (e.code === 'Tab') e.preventDefault();
    const cur = this.actions.get(action) || { down: false, pressed: false, heldSince: 0 };
    if (down && !cur.down) {
      cur.down = true;
      cur.pressed = true;
      cur.heldSince = performance.now();
      if (this.onAction) this.onAction(action, e);
    } else if (!down) {
      cur.down = false;
    }
    this.actions.set(action, cur);
  }

  isDown(action) {
    return !!this.actions.get(action)?.down;
  }

  // True once per physical press.
  consumePress(action) {
    const cur = this.actions.get(action);
    if (cur && cur.pressed) {
      cur.pressed = false;
      return true;
    }
    return false;
  }

  // Press edge or repeat while held (for hold-to-repeat interactions).
  // A press is never lost if the key is released before the next frame.
  consumeRepeat(action, repeatMs = 160) {
    const cur = this.actions.get(action);
    if (!cur) return false;
    const now = performance.now();
    if (cur.pressed) {
      cur.pressed = false;
      cur.lastRepeat = now;
      return true;
    }
    if (!cur.down) return false;
    if (now - (cur.lastRepeat ?? 0) >= repeatMs) {
      cur.lastRepeat = now;
      return true;
    }
    return false;
  }

  consumeMouse() {
    const dx = this.mouseDX;
    const dy = this.mouseDY;
    this.mouseDX = 0;
    this.mouseDY = 0;
    return { dx, dy };
  }

  releaseAll() {
    for (const cur of this.actions.values()) {
      cur.down = false;
      cur.pressed = false;
    }
  }

  clearEdges() {
    for (const cur of this.actions.values()) cur.pressed = false;
  }
}
