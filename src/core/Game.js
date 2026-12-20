import { Engine } from './Engine.js';
import { EventBus } from './EventBus.js';
import { Input } from './Input.js';
import { CONFIG, DEFAULT_SETTINGS, QUALITY_PRESETS } from './config.js';
import { World } from '../world/World.js';
import { ProductRenderer } from '../products/ProductRenderer.js';
import { Inventory } from '../inventory/Inventory.js';
import { CarrySystem } from '../systems/CarrySystem.js';
import { Player } from '../player/Player.js';
import { Interaction } from '../interaction/Interaction.js';
import { Economy } from '../economy/Economy.js';
import { Upgrades } from '../upgrades/Upgrades.js';
import { DayCycle } from '../systems/DayCycle.js';
import { Suppliers } from '../suppliers/Suppliers.js';
import { CustomerManager } from '../customers/CustomerManager.js';
import { PathGraph } from '../customers/PathGraph.js';
import { Cashier } from '../cashier/Cashier.js';
import { AudioManager } from '../audio/AudioManager.js';
import { SaveSystem } from '../save/SaveSystem.js';
import { UIManager } from '../ui/UIManager.js';
import { StaffNpc } from '../customers/StaffNpc.js';
import { staffLook } from '../customers/avatar.js';
import { ModelLibrary } from '../world/ModelLibrary.js';
import { PRODUCTS, PRODUCT_MAP } from '../data/products.js';

// v2: first-run GPU auto-detect (light profile on integrated GPUs) — drops old saved presets
const SETTINGS_KEY = 'iraqi_supermarket_settings_v2';
const fmt = (n) => Math.round(n).toLocaleString('en-US');

export class Game {
  constructor(container, uiRoot) {
    this.engine = new Engine(container);
    this.bus = new EventBus();
    this.input = new Input(window);
    this.audio = new AudioManager();
    this.ui = new UIManager(uiRoot, this.audio);
    this.ui.game = this;
    this.save = new SaveSystem();
    this.settings = { ...DEFAULT_SETTINGS };

    this.inventory = new Inventory(this.bus);
    this.world = new World(this.engine, this.bus, this.inventory);
    this.productRenderer = new ProductRenderer(this.engine.scene);
    this.world.productRenderer = this.productRenderer;
    this.engine.scene.add(this.engine.camera);
    this.inventory.attachShelves(this.world.shelves);
    this.carry = new CarrySystem(this.bus, this.productRenderer, this.engine.camera);
    this.player = new Player(this.engine, this.world, this.bus);
    this.interaction = new Interaction(this.engine.camera);

    this.economy = new Economy(this.bus);
    this.upgrades = new Upgrades(this.bus);
    this.dayCycle = new DayCycle(this.bus);
    this.suppliers = new Suppliers(this.bus, this.economy, this.inventory, this.upgrades, this.world);
    this.graph = new PathGraph();
    this.customers = new CustomerManager({
      bus: this.bus,
      world: this.world,
      inventory: this.inventory,
      economy: this.economy,
      upgrades: this.upgrades,
      graph: this.graph
    });
    this.cashier = new Cashier(this.bus, this.economy, this.inventory, this.upgrades);

    // Visual staff NPCs (toggled by the worker / cashier upgrades)
    this.workerNpc = new StaffNpc(this.world, staffLook('worker'), [
      { x: -1.4, z: -13.8 }, { x: 0, z: -11.6 }, { x: 0, z: -7.4 }, { x: -4.1, z: -7.4 },
      { x: -4.1, z: -4.3 }, { x: 0, z: -4.3 }
    ], { speed: 1.05, pauseAt: 1.3 });
    this.cashierNpc = new StaffNpc(this.world, staffLook('cashier'), [{ x: 3.3, z: -3.0 }], { static: true, yaw: 0.18 });

    this.mode = 'boot'; // boot | menu | playing | panel | paused | report
    this.panelReturnMode = 'playing';
    this.lastReport = null;
    this.promptInfo = { item: null, hit: null, label: '' };
    this.workerTimer = 2.5;
    this.autosaveTimer = 0;
    this.acc = 0;
    this.lastTime = performance.now();
    this.lastRenderTime = 0;
    this.shadowTimer = 0;
    this._ftAvg = 16;
    this._perfTimer = 0;
    this._outdoorMix = -1;
    this.hadLock = false;
    this.settingSaveTimer = null;
    this._lastLightHour = this.dayCycle.hour;
    this._raf = (t) => this.frame(t);
    this._unlockAudio = () => {
      this.audio.init();
      this.audio.startAmbient();
    };
  }

  // ---------------------------------------------------------------- boot
  start() {
    this.ui.build();
    this.loadSettings();
    this.applySettings();
    this.wireEvents();
    this.world.applyUpgrades(this.upgrades.owned);
    this.world.setDoor(true);
    this.world.setTime(16.8);
    this.ui.showMenu(this.save.hasSave() ? this.save.peekMeta() : null);
    this.mode = 'menu';
    window.addEventListener('pointerdown', this._unlockAudio, { once: true });
    window.addEventListener('keydown', this._unlockAudio, { once: true });
    window.addEventListener('beforeunload', () => {
      if (this.mode !== 'menu' && this.mode !== 'boot') this.saveGame(true);
    });
    this.lastTime = performance.now();
    requestAnimationFrame(this._raf);
    // Hide the loader with a timer — never gate UI on a rAF tick
    setTimeout(() => this.ui.hideLoading(), 120);
  }

  wireEvents() {
    this.input.onAction = (action) => this.onAction(action);

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.engine.canvas;
      this.input.locked = locked;
      if (locked) {
        this.hadLock = true;
      } else if (this.mode === 'playing' && this.hadLock) {
        this.hadLock = false;
        this.pause();
      }
    });
    document.addEventListener('pointerlockerror', () => {
      this.input.fallbackLook = true;
    });
    // Pause audio processing while the tab is hidden (saves CPU/battery)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.audio.suspend();
      else if (this.audio.ctx) this.audio.resume();
    });

    this.bus.on('toast', (p) => this.ui.toast(p.msg, p.type || 'ok'));
    this.bus.on('footstep', (p) => this.audio.play('step', p));
    this.bus.on('door:changed', (open) => this.audio.play('door', { open }));
    this.bus.on('bdoor:changed', (open) => this.audio.play('door', { open }));
    this.bus.on('customer:enter', () => this.audio.play('chime'));
    this.bus.on('day:closing', () => this.endDay());
    this.bus.on('cart:changed', () => {
      if (this.ui.activePanel === 'suppliers') this.ui.renderPanel(true);
    });
    this.bus.on('cashier:changed', () => {
      if (this.ui.activePanel === 'cashier') this.ui.renderPanel();
    });
    this.bus.on('cashier:scan', () => this.audio.play('scan'));
    this.bus.on('cashier:paid', () => {
      this.audio.play('pay');
      this.audio.play('cash');
    });
    this.bus.on('sale', (p) => {
      this.ui.toast(`🧾 تم بيع ${p.items} قطعة — ${fmt(p.total)} د.ع (${p.customerName})`, 'gold', 2600);
    });
    this.bus.on('inventory:changed', () => {
      if (this.ui.activePanel === 'inventory') this.ui.renderPanel(true);
    });
    this.bus.on('customer:complain', (p) => {
      if (p.kind === 'wait') this.audio.play('angry');
    });

    this.ui.actions = {
      hasSave: () => this.save.hasSave() && !!this.save.read(),
      newGame: () => this.newGame(),
      continueGame: () => this.continueGame(),
      openPanel: (name) => this.openPanel(name),
      closePanel: () => this.closePanel(),
      resume: () => this.resume(),
      save: () => this.saveGame(false),
      requestCloseDay: () => this.requestCloseDay(),
      toMenu: () => this.toMenu(),
      nextDay: () => this.nextDay(),
      setQuality: (q) => this.setQuality(q),
      toggleShadows: () => this.toggleShadows(),
      toggleMute: () => this.toggleMute(),
      setFps: (v) => this.setFps(v),
      toggleAutoRes: () => this.toggleAutoRes(),
      setSensitivity: (v) => this.setSensitivity(v),
      setVolume: (v) => this.setVolume(v),
      buyUpgrade: (id) => this.buyUpgrade(id),
      cartAdd: (pid, n) => this.suppliers.add(pid, n),
      cartClear: () => this.suppliers.clearCart(),
      placeOrder: () => this.placeOrder(),
      adjustMarkup: (pid, dir) => this.adjustMarkup(pid, dir),
      cashierScan: () => this.cashierScan(),
      cashierPay: () => this.cashierPay(),
      closeCashier: () => this.closeCashier(),
      wipeSave: () => {
        this.save.clear();
        this.ui.toast('تم مسح الحفظ المحلي', 'ok');
        if (this.mode === 'menu') this.ui.showMenu(null);
      }
    };

    // World interaction handlers
    this.world.handlers = {
      shelfLabel: (shelf, hit) => this.shelfLabel(shelf, hit),
      shelf: (shelf, hit) => this.onShelfInteract(shelf, hit),
      binLabel: (pid) => this.binLabel(pid),
      bin: (pid) => this.onBinInteract(pid),
      registerLabel: () => this.registerLabel(),
      register: () => this.onRegisterInteract(),
      closeDayLabel: () => 'إغلاق المتجر وإنهاء اليوم',
      closeDay: () => this.requestCloseDay(),
      pc: () => this.openPanel('suppliers'),
      delivery: (box) => this.onDeliveryInteract(box),
      door: () => this.world.toggleDoor(),
      bdoor: () => this.world.toggleBackDoor()
    };
  }

  // ---------------------------------------------------------------- settings
  // Reads the WebGL renderer name so first-run settings can pick a safe profile on
  // integrated GPUs (keeps the user's laptop cool instead of pinning the iGPU).
  detectGpu() {
    try {
      const gl = this.engine.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
      this.gpuName = name;
      if (/intel|uhd|iris|hd graphics|microsoft basic|llvmpipe|swiftshader|software/i.test(name)) return 'low';
      if (/nvidia|geforce|rtx|gtx|radeon|apple m\d|arc/i.test(name)) return 'high';
      return 'medium';
    } catch {
      this.gpuName = '';
      return 'medium';
    }
  }

  loadSettings() {
    let saved = null;
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch {
      /* ignore corrupt settings */
    }
    const gpu = this.detectGpu();
    if (saved) {
      this.settings = { ...DEFAULT_SETTINGS, ...saved };
    } else if (gpu === 'low') {
      // First run on a low-end / integrated GPU: light profile (no shadows, 30 fps cap)
      this.settings = { ...DEFAULT_SETTINGS, quality: 'low', shadows: false, fpsCap: 30, autoRes: true };
      this._autoLow = true;
    }
    if (!QUALITY_PRESETS[this.settings.quality]) this.settings.quality = 'medium';
  }

  saveSettings() {
    clearTimeout(this.settingSaveTimer);
    this.settingSaveTimer = setTimeout(() => {
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
      } catch {
        /* ignore quota */
      }
    }, 150);
  }

  applySettings() {
    const q = QUALITY_PRESETS[this.settings.quality] ? this.settings.quality : 'medium';
    this.engine.setQuality(q, !!this.settings.shadows);
    this.world.applyQuality(q, !!this.settings.shadows);
    this.player.sensitivity = Number(this.settings.sensitivity) || 1;
    this.audio.setVolume(Number(this.settings.volume));
    this.audio.setMuted(!!this.settings.muted);
    if (!this.settings.autoRes) this.engine.setRenderScale(1);
    if (!Number.isFinite(Number(this.settings.fpsCap))) this.settings.fpsCap = 60;
  }

  setFps(v) {
    this.settings.fpsCap = [0, 30, 60].includes(v) ? v : 60;
    if (this.ui.activePanel === 'settings') this.ui.renderPanel();
    this.saveSettings();
  }

  toggleAutoRes() {
    this.settings.autoRes = !this.settings.autoRes;
    if (!this.settings.autoRes) this.engine.setRenderScale(1);
    this._perfTimer = 0;
    if (this.ui.activePanel === 'settings') this.ui.renderPanel();
    this.saveSettings();
  }

  syncStaffNpcs() {
    this.workerNpc?.setVisible(this.upgrades.has('worker'));
    this.cashierNpc?.setVisible(this.upgrades.has('cashier'));
  }

  setQuality(q) {
    if (!QUALITY_PRESETS[q] || q === this.settings.quality) return;
    this.settings.quality = q;
    if (q === 'low') this.settings.shadows = false;
    else if (!this.settings.shadows && q !== 'medium') this.settings.shadows = true;
    this.applySettings();
    if (this.ui.activePanel === 'settings') this.ui.renderPanel();
    this.saveSettings();
  }

  toggleShadows() {
    this.settings.shadows = !this.settings.shadows;
    this.applySettings();
    if (this.ui.activePanel === 'settings') this.ui.renderPanel();
    this.saveSettings();
  }

  toggleMute() {
    this.settings.muted = !this.settings.muted;
    this.applySettings();
    if (this.ui.activePanel === 'settings') this.ui.renderPanel();
    this.saveSettings();
  }

  setSensitivity(v) {
    this.settings.sensitivity = Math.max(0.3, Math.min(2.5, Number(v) || 1));
    this.player.sensitivity = this.settings.sensitivity;
    this.saveSettings();
  }

  setVolume(v) {
    this.settings.volume = Math.max(0, Math.min(1, Number(v)));
    this.audio.setVolume(this.settings.volume);
    this.saveSettings();
  }

  // ---------------------------------------------------------------- modes
  setMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    const playing = mode === 'playing';
    this.input.enabled = playing;
    if (playing) {
      this.input.fallbackLook = false;
      this.requestPointerLock();
    } else {
      this.input.releaseAll();
      this.input.mouseDX = 0;
      this.input.mouseDY = 0;
      if (document.pointerLockElement) document.exitPointerLock?.();
      this.hadLock = false;
      if (this.promptInfo.label) {
        this.promptInfo = { item: null, hit: null, label: '' };
        this.updateHud();
      }
    }
  }

  requestPointerLock() {
    const c = this.engine.canvas;
    if (!c.requestPointerLock) {
      this.input.fallbackLook = true;
      return;
    }
    try {
      const p = c.requestPointerLock();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          this.input.fallbackLook = true;
        });
      }
    } catch {
      this.input.fallbackLook = true;
    }
  }

  onAction(action) {
    switch (action) {
      case 'pause':
        if (this.ui.modalOpen) break;
        if (this.mode === 'playing') this.pause();
        else if (this.mode === 'panel') this.closePanel();
        else if (this.mode === 'paused') this.resume();
        break;
      case 'inventory':
        this.togglePanel('inventory');
        break;
      case 'suppliers':
        this.togglePanel('suppliers');
        break;
      case 'upgrades':
        this.togglePanel('upgrades');
        break;
      case 'reports':
        this.togglePanel('reports');
        break;
      case 'closePanel':
        if (this.mode === 'panel') {
          if (this.ui.activePanel === 'cashier') this.closeCashier();
          else this.closePanel();
        }
        break;
      case 'confirm':
        if (this.mode === 'panel' && this.ui.activePanel === 'cashier') this.cashierPay();
        break;
      case 'interact':
        if (this.mode === 'panel' && this.ui.activePanel === 'cashier') this.cashierScan();
        break;
      default:
        break;
    }
  }

  togglePanel(name) {
    if (this.mode === 'panel' && this.ui.activePanel === name) {
      this.closePanel();
      return;
    }
    if (this.mode === 'playing' || this.mode === 'panel') this.openPanel(name);
  }

  openPanel(name) {
    if (this.mode === 'report' || this.mode === 'boot') return;
    this.audio.init();
    if (this.mode === 'playing' || this.mode === 'paused' || this.mode === 'menu') {
      this.panelReturnMode = this.mode;
    }
    if (this.mode === 'playing') this.setMode('panel');
    else if (this.mode === 'paused') this.mode = 'panel';
    this.ui.openPanel(name);
  }

  closePanel() {
    const name = this.ui.activePanel;
    if (!name) return;
    if (name === 'cashier' && this.cashier.session) this.cashier.cancel();
    this.ui.closePanel();
    if (this.mode === 'panel') {
      const ret = this.panelReturnMode;
      if (ret === 'paused') {
        this.mode = 'paused';
        this.input.enabled = false;
      } else {
        this.setMode('playing');
      }
    }
  }

  pause() {
    if (this.mode !== 'playing') return;
    this.ui.closePanel();
    this.setMode('paused');
    this.ui.setPause(true, {
      day: this.dayCycle.day,
      money: this.economy.balance,
      queue: this.customers.queue.length
    });
    this.saveGame(true);
  }

  resume() {
    if (this.mode !== 'paused') return;
    this.ui.setPause(false);
    this.setMode('playing');
  }

  // ---------------------------------------------------------------- game flow
  newGame() {
    this.audio.init();
    this.audio.startAmbient();
    this.ui.hideMenu();
    this.ui.setPause(false);
    this.ui.hideConfirm();
    this.ui.closePanel();

    this.customers.reset();
    this.cashier.reset();
    this.carry.clear();
    this.world.clearDeliveryBoxes();
    this.upgrades.reset();
    this.inventory.reset();
    this.world.applyUpgrades(this.upgrades.owned);
    this.inventory.seedStartingStock();
    this.economy.reset();
    this.dayCycle.reset();
    this.suppliers.reset();
    this.lastReport = null;
    this.world.setDoor(true);
    this.world.setBackDoor(false);
    this.world.refreshProducts();
    this.syncStaffNpcs();
    const h = this.dayCycle.hour;
    this.world.setTime(h);
    this._lastLightHour = h;
    this.player.reset(0, 5.4, 0, 0.02);

    this.workerTimer = 2.5;
    this.autosaveTimer = 0;
    this.acc = 0;
    this.ui.showHud(true);
    this.setMode('playing');
    this.updateHud();
    this.audio.play('chime');
    this.ui.toast('مرحباً بك في متجرك! ادخل من الباب، ثم خذ البضاعة من المخزن وعبّئ الرفوف', 'gold', 6500);
    if (this._autoLow && !this._autoLowNotified) {
      this._autoLowNotified = true;
      this.ui.toast('⚡ كرت الشاشة مدمج — تم تفعيل الوضع الخفيف (جودة منخفضة + حد 30 إطار) لتجنب تسخين الجهاز. غيّره من الإعدادات', 'ok', 8000);
    }
    this.saveGame(true);
  }

  continueGame() {
    const data = this.save.read();
    if (!data) {
      this.ui.toast('لا يوجد حفظ صالح للمتابعة', 'warn');
      return;
    }
    this.audio.init();
    this.audio.startAmbient();
    this.loadFromData(data);
    this.beginPlaying();
    this.ui.toast(`تم استعادة اللعبة — اليوم ${this.dayCycle.day}`, 'ok');
    if (this.dayCycle.phase === 'closing') {
      this.endDay(true);
    }
  }

  loadFromData(data) {
    this.customers.reset();
    this.cashier.reset();
    this.carry.clear();
    this.world.clearDeliveryBoxes();
    this.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
    if (!QUALITY_PRESETS[this.settings.quality]) this.settings.quality = 'medium';
    this.upgrades.restore(data.upgrades);
    this.economy.restore(data.economy);
    this.dayCycle.restore(data.dayCycle);
    this.world.applyUpgrades(this.upgrades.owned);
    this.inventory.restore(data.inventory);
    this.suppliers.reset();
    this.suppliers.orderSeq = data.orderSeq || 0;
    for (const d of data.deliveries || []) {
      if (d && Array.isArray(d.items)) this.world.addDeliveryBox(d);
    }
    this.carry.restore(data.carry);
    const p = data.player || { x: 0, z: 2.6, yaw: 0, pitch: 0 };
    this.player.reset(Number.isFinite(p.x) ? p.x : 0, Number.isFinite(p.z) ? p.z : 2.6, Number.isFinite(p.yaw) ? p.yaw : 0, Number.isFinite(p.pitch) ? p.pitch : 0);
    if (data.stats?.customers) this.customers.stats = { ...this.customers.stats, ...data.stats.customers };
    this.lastReport = data.lastReport || null;
    if (data.doors) {
      this.world.setDoor(data.doors.entrance !== false);
      this.world.setBackDoor(!!data.doors.back);
    }
    this.applySettings();
    this.syncStaffNpcs();
    this.world.refreshProducts();
  }

  beginPlaying() {
    this.ui.hideMenu();
    this.ui.setPause(false);
    this.ui.hideConfirm();
    this.ui.closePanel();
    this.ui.showHud(true);
    this.world.setDoor(true);
    const h = this.dayCycle.hour;
    this.world.setTime(h);
    this._lastLightHour = h;
    this.acc = 0;
    this.autosaveTimer = 0;
    this.workerTimer = 2.5;
    this.setMode('playing');
    this.updateHud();
  }

  buildSaveData() {
    return {
      version: CONFIG.SAVE_VERSION,
      economy: this.economy.snapshot(),
      dayCycle: this.dayCycle.snapshot(),
      upgrades: this.upgrades.snapshot(),
      inventory: this.inventory.snapshot(),
      deliveries: this.world.getDeliverySnapshot(),
      orderSeq: this.suppliers.orderSeq,
      carry: this.carry.snapshot(),
      player: { x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw, pitch: this.player.pitch },
      stats: { customers: this.customers.snapshotStats() },
      lastReport: this.lastReport,
      doors: { entrance: this.world.doorOpen, back: this.world.backDoorOpen },
      settings: { ...this.settings }
    };
  }

  saveGame(silent = false) {
    if (this.mode === 'menu' || this.mode === 'boot') {
      if (!silent) this.ui.toast('ابدأ لعبة أولاً قبل الحفظ', 'info');
      return false;
    }
    const ok = this.save.write(this.buildSaveData());
    if (!silent) this.ui.toast(ok ? '💾 تم حفظ اللعبة' : 'تعذر حفظ اللعبة', ok ? 'ok' : 'danger');
    return ok;
  }

  toMenu() {
    this.saveGame(true);
    this.ui.setPause(false);
    this.ui.closePanel();
    this.cashier.cancel();
    this.setMode('menu');
    this.ui.showMenu(this.save.hasSave() ? this.save.peekMeta() : null);
    this.ui.showHud(false);
    this.world.setTime(16.8);
  }

  requestCloseDay() {
    if (this.dayCycle.phase !== 'open') return;
    const doIt = () => {
      this.ui.setPause(false);
      this.ui.closePanel();
      this.dayCycle.closeNow();
    };
    if (this.mode === 'paused') {
      this.ui.setPause(false);
      this.ui.confirm('إغلاق المتجر', 'هل تريد إغلاق المتجر الآن وإنهاء اليوم وعرض التقرير؟', doIt, 'نعم، أغلق المتجر');
    } else {
      doIt();
    }
  }

  endDay(resuming = false) {
    if (this.mode === 'report') return;
    if (!resuming) {
      const salaries = (this.upgrades.has('worker') ? CONFIG.WORKER_SALARY : 0) + (this.upgrades.has('cashier') ? CONFIG.CASHIER_SALARY : 0);
      const record = this.economy.endDay(this.dayCycle.day, {
        rent: CONFIG.RENT_PER_DAY,
        electricity: CONFIG.ELECTRICITY_PER_DAY,
        salaries
      });
      this.lastReport = record;
      this.customers.reset();
      this.cashier.reset();
      this.carry.clear();
      this.world.setDoor(false);
      this.saveGame(true);
    }
    if (!this.lastReport) {
      this.lastReport = {
        day: this.dayCycle.day, revenue: 0, expenses: 0, net: 0, items: 0, sales: 0,
        balance: this.economy.balance, debt: this.economy.debt,
        breakdown: { supplier: 0, upgrades: 0, other: 0, rent: 0, electricity: 0, salaries: 0, debtRepay: 0 }
      };
    }
    this.setMode('report');
    this.ui.setPause(false);
    this.ui.showHud(false);
    this.ui.openPanel('dayreport');
    this.audio.play('day');
  }

  nextDay() {
    if (this.mode !== 'report') return;
    this.dayCycle.nextDay();
    this.lastReport = null;
    this.ui.closePanel();
    this.ui.showHud(true);
    this.world.setDoor(true);
    const h = this.dayCycle.hour;
    this.world.setTime(h);
    this._lastLightHour = h;
    this.setMode('playing');
    this.updateHud();
    this.audio.play('chime');
    this.ui.toast(`☀ اليوم ${this.dayCycle.day} — المتجر مفتوح للزبائن`, 'gold');
    this.saveGame(true);
  }

  // ---------------------------------------------------------------- interaction handlers
  shelfFromHit(shelf, hit) {
    return shelf.fromWorldHit(hit.point);
  }

  shelfLabel(shelf, hit) {
    const idx = shelf.fromWorldHit(hit.point);
    const slot = shelf.slots[idx];
    const cat = CONFIG.CATEGORY_NAMES[shelf.category] || 'عام';
    if (this.carry.isEmpty) {
      if (!slot) return `رف ${cat} — خانة فارغة`;
      const p = PRODUCT_MAP[slot.pid];
      return `التقاط ${p.icon} ${p.name} (${slot.count}/${CONFIG.SLOT_CAP}) من رف ${cat}`;
    }
    const held = PRODUCT_MAP[this.carry.pid];
    if (!slot) return `وضع ${held.icon} ${held.name} على رف ${cat} (${this.carry.count} في اليد)`;
    if (slot.pid === this.carry.pid) {
      return slot.count >= CONFIG.SLOT_CAP
        ? `الخانة ممتلئة (${slot.count}/${CONFIG.SLOT_CAP}) — اختر خانة أخرى`
        : `وضع ${held.icon} ${held.name} (${slot.count}/${CONFIG.SLOT_CAP})`;
    }
    const other = PRODUCT_MAP[slot.pid];
    return `الخانة تحتوي ${other.name} (${slot.count}) — ارفعها أولاً أو اختر خانة فارغة`;
  }

  onShelfInteract(shelf, hit) {
    const idx = shelf.fromWorldHit(hit.point);
    const slot = shelf.slots[idx];
    if (this.carry.isEmpty) {
      if (!slot) {
        this.audio.play('error');
        return;
      }
      const pid = slot.pid;
      const want = Math.min(this.carry.cap, slot.count);
      const taken = this.world.shelves.take(shelf.id, idx, want);
      if (taken > 0) {
        this.carry.add(pid, taken);
        this.world.refreshProducts();
        this.audio.play('pickup');
      }
      return;
    }
    const pid = this.carry.pid;
    if (!slot || (slot.pid === pid && slot.count < CONFIG.SLOT_CAP)) {
      if (this.world.shelves.place(shelf.id, idx, pid)) {
        this.carry.remove(1);
        this.world.refreshProducts();
        this.audio.play('place');
      }
    } else {
      this.audio.play('error');
    }
  }

  binLabel(pid) {
    const p = PRODUCT_MAP[pid];
    const n = this.inventory.storageOf(pid);
    if (n <= 0) return `${p.icon} ${p.name} — المخزن فارغ (اطلب من المجهزين)`;
    if (!this.carry.canTake(pid)) return `اليدان ممتلئتان بمنتج آخر (${this.carry.count}/${this.carry.cap}) — ضعها على الرف أولاً`;
    if (this.carry.room <= 0) return `اليدان ممتلئتان (${this.carry.count}/${this.carry.cap}) — ضعها على الرف أولاً`;
    return `أخذ ${p.icon} ${p.name} من المخزن (متوفر ${n} — ستأخذ ${Math.min(n, this.carry.room)})`;
  }

  onBinInteract(pid) {
    const n = this.inventory.storageOf(pid);
    if (n <= 0 || !this.carry.canTake(pid)) {
      this.audio.play('error');
      return;
    }
    const take = Math.min(n, this.carry.room);
    if (take <= 0) {
      this.audio.play('error');
      return;
    }
    this.inventory.removeStorage(pid, take);
    this.carry.add(pid, take);
    this.audio.play('pickup');
  }

  registerLabel() {
    if (this.cashier.session) return 'متابعة محاسبة الزبون الحالي';
    const front = this.customers.frontCustomer();
    if (front) return `بدء المحاسبة — ${front.name} (${front.cart.length} منتج)`;
    if (this.customers.queue.length > 0) return 'الزبون قادم إلى الصندوق...';
    return 'الكاشير — لا يوجد زبون جاهز للدفع';
  }

  onRegisterInteract() {
    if (this.cashier.session) {
      this.openPanel('cashier');
      return;
    }
    const front = this.customers.frontCustomer();
    if (!front) {
      this.audio.play('error');
      this.ui.toast('لا يوجد زبون واقف عند الصندوق حالياً', 'info');
      return;
    }
    if (this.upgrades.has('cashier')) {
      this.ui.toast('الكاشير الموظف يتولى المحاسبة تلقائياً', 'info');
      return;
    }
    this.cashier.startSession(front);
    this.openPanel('cashier');
  }

  cashierScan() {
    const s = this.cashier.session;
    if (!s) return;
    const line = this.cashier.scanNext();
    if (line) {
      this.audio.play('scan');
      this.ui.renderPanel();
    } else {
      this.audio.play('error');
    }
  }

  cashierPay() {
    const s = this.cashier.session;
    if (!s) return;
    if (!this.cashier.allScanned()) {
      this.audio.play('error');
      this.ui.toast('امسح جميع المنتجات أولاً', 'warn');
      return;
    }
    const customer = s.customer;
    const res = this.cashier.finish();
    if (!res) return;
    this.audio.play('pay');
    this.audio.play('cash', {});
    this.ui.toast(`💵 استلمت ${fmt(res.total)} د.ع من ${res.customerName} — شكراً لزيارتكم`, 'gold');
    this.customers.onPaid(customer);
    const next = this.customers.frontCustomer();
    if (next && this.mode === 'panel') {
      this.cashier.startSession(next);
    }
    this.ui.renderPanel();
  }

  closeCashier() {
    if (this.cashier.session) this.cashier.cancel();
    if (this.ui.activePanel === 'cashier' && this.mode === 'panel') {
      this.closePanel();
    } else if (this.ui.activePanel === 'cashier') {
      this.ui.renderPanel();
    }
  }

  onDeliveryInteract(box) {
    const res = this.suppliers.unpack(box);
    this.audio.play('place');
    this.ui.toast(
      `📦 تم تفريغ صندوق ${box.name}: +${res.units} وحدة إلى المخزن${res.lost ? ` (ضاع ${res.lost} — المخزن ممتلئ)` : ''}`,
      res.lost ? 'warn' : 'ok'
    );
  }

  // ---------------------------------------------------------------- shop systems
  buyUpgrade(id) {
    const res = this.upgrades.buy(id, this.economy);
    if (!res.ok) {
      this.audio.play('error');
      this.ui.toast(res.reason || 'لا يمكن الشراء الآن', 'warn');
      return;
    }
    this.world.applyUpgrades(this.upgrades.owned);
    this.syncStaffNpcs();
    this.audio.play('chime');
    this.ui.toast(`🛠️ تم شراء: ${res.def.name}`, 'gold');
    if (id === 'worker') this.workerTimer = 1.0;
    if (this.ui.activePanel === 'upgrades') this.ui.renderPanel(true);
    this.saveGame(true);
  }

  placeOrder() {
    const res = this.suppliers.placeOrder();
    if (!res.ok) {
      this.audio.play('error');
      this.ui.toast(res.reason || 'تعذر إرسال الطلبية', 'warn');
      return;
    }
    this.audio.play('chime');
    this.ui.toast(`🚚 تم إرسال الطلبية (${fmt(res.total)} د.ع) — الصناديق بانتظارك في منطقة الاستلام بالمخزن`, 'ok', 4200);
    if (res.borrowed > 0) this.ui.toast(`🧾 أُضيف ${fmt(res.borrowed)} د.ع إلى دين المجهز`, 'warn');
    if (this.ui.activePanel === 'suppliers') this.ui.renderPanel(true);
    this.saveGame(true);
  }

  adjustMarkup(pid, dir) {
    const m = this.inventory.adjustMarkup(pid, dir);
    this.audio.play('ui');
    if (this.ui.activePanel === 'inventory') this.ui.renderPanel(true);
    return m;
  }

  updateWorker(dt) {
    if (!this.upgrades.has('worker')) return;
    this.workerTimer -= dt;
    if (this.workerTimer > 0) return;
    this.workerTimer = 1.8;
    const moved = this.workerRestock();
    if (moved > 0) {
      this.world.refreshProducts();
      this.audio.play('restock');
    }
  }

  workerRestock() {
    const inv = this.inventory;
    const sm = this.world.shelves;
    const owned = this.upgrades.owned;
    // 1) Top up partially filled slots first
    for (const shelf of sm.list()) {
      for (let i = 0; i < shelf.slots.length; i++) {
        const slot = shelf.slots[i];
        if (slot && slot.count < CONFIG.SLOT_CAP && inv.storageOf(slot.pid) > 0) {
          const n = Math.min(CONFIG.SLOT_CAP - slot.count, inv.storageOf(slot.pid));
          inv.removeStorage(slot.pid, n);
          slot.count += n;
          return n;
        }
      }
    }
    // 2) Fill an empty slot with a matching product from storage
    for (const shelf of sm.list()) {
      const empty = shelf.slots.indexOf(null);
      if (empty < 0) continue;
      let pid = null;
      if (shelf.category !== 'any') {
        const p = PRODUCTS.find((x) => x.cat === shelf.category && inv.storageOf(x.id) > 0);
        pid = p ? p.id : null;
      } else {
        const p = PRODUCTS.find((x) => inv.isUnlocked(x.id, owned) && inv.storageOf(x.id) > 0);
        pid = p ? p.id : null;
      }
      if (!pid) continue;
      const n = Math.min(CONFIG.SLOT_CAP, inv.storageOf(pid));
      if (n <= 0) continue;
      inv.removeStorage(pid, n);
      shelf.slots[empty] = { pid, count: n };
      return n;
    }
    return 0;
  }

  // ---------------------------------------------------------------- loop
  frame(now) {
    requestAnimationFrame(this._raf);
    // Hidden tab: do no simulation or render work at all
    if (document.hidden) {
      this.lastTime = now;
      this.lastRenderTime = now;
      return;
    }
    // Optional FPS cap: skip whole frames (less CPU/GPU/battery, cooler machine)
    const cap = Number(this.settings.fpsCap ?? 60);
    const minInterval = cap > 0 ? 1000 / cap : 0;
    const sinceRender = now - this.lastRenderTime;
    if (minInterval && sinceRender < minInterval - 2) return;
    this.lastRenderTime = minInterval ? now - Math.max(0, sinceRender - minInterval) : now;
    const rawMs = now - this.lastTime;
    this.lastTime = now;
    // Cap dt so a stall never spirals; slow machines get catch-up steps (up to 0.24s per frame)
    const dt = Math.min(Math.max(rawMs / 1000, 0), 0.24);
    if (this.mode === 'playing') {
      this.adaptQuality(rawMs, cap);
      this.acc = Math.min(this.acc + dt, 0.24);
      const STEP = 1 / 60;
      let guard = 0;
      while (this.acc >= STEP && guard < 14) {
        this.step(STEP);
        this.acc -= STEP;
        guard++;
        if (this.mode !== 'playing') break;
      }
      this.updateHud();
    } else if (this.mode === 'menu') {
      this.world.update(dt);
      this.updateMenuCamera(now);
    } else if (this.mode === 'report' || this.mode === 'panel' || this.mode === 'paused') {
      this.world.update(dt);
    }
    // On-demand shadow map: refresh ~3×/s or immediately when the world marks itself dirty
    if (this.engine.renderer.shadowMap.enabled) {
      this.shadowTimer += dt;
      if (this.world.shadowsDirty || this.shadowTimer >= 0.35) {
        this.engine.renderer.shadowMap.needsUpdate = true;
        this.world.shadowsDirty = false;
        this.shadowTimer = 0;
      }
    }
    this.engine.render();
  }

  // Adaptive resolution guard: if the frame rate stays low, lower the render scale in
  // steps (0.6 .. 1.0); raise it back slowly when the machine keeps up.
  adaptQuality(rawMs, cap) {
    if (!this.settings.autoRes) return;
    if (cap > 0 && cap < 50) return; // 30-fps cap is low by design, not by load
    const ms = Math.min(rawMs, 250);
    this._ftAvg = this._ftAvg * 0.92 + ms * 0.08;
    this._perfTimer += ms;
    if (this._perfTimer < 2000) return;
    this._perfTimer = 0;
    const fps = 1000 / Math.max(1, this._ftAvg);
    const scale = this.engine.renderScale;
    if (fps < 46 && scale > 0.6) this.engine.setRenderScale(Math.max(0.6, scale - 0.1));
    else if (fps > 57 && scale < 1) this.engine.setRenderScale(Math.min(1, scale + 0.05));
  }

  updateMenuCamera(now) {
    const t = now / 1000;
    const cam = this.engine.camera;
    cam.position.set(Math.sin(t * 0.11) * 4.6, 2.7 + Math.sin(t * 0.19) * 0.15, 8.8 + Math.cos(t * 0.14) * 0.9);
    cam.lookAt(0, 2.2, 0);
  }

  step(dt) {
    this.player.update(dt, this.input);
    this.world.update(dt);
    this.dayCycle.update(dt);
    if (this.mode !== 'playing') return;

    const h = this.dayCycle.hour;
    if (Math.abs(h - this._lastLightHour) > 0.08) {
      this._lastLightHour = h;
      this.world.setTime(h);
    }

    this.customers.update(dt, this.dayCycle);
    this.cashier.updateAuto(dt, this.customers);
    this.updateWorker(dt);
    this.workerNpc.update(dt);
    this.cashierNpc.update(dt);
    // Street ambience grows as the player walks out onto the pavement / road
    const outT = Math.max(0, Math.min(1, (this.player.pos.z - 0.4) / 4));
    if (Math.abs(outT - this._outdoorMix) > 0.06) {
      this._outdoorMix = outT;
      this.audio.setOutdoorMix(outT);
    }

    const res = this.interaction.update(this.world.interactables);
    this.promptInfo = res;
    if (res.item) {
      const repeatKind = res.item.kind === 'shelf' || res.item.kind === 'bin';
      const trigger = repeatKind ? this.input.consumeRepeat('interact', 170) : this.input.consumePress('interact');
      if (trigger) {
        try {
          res.item.interact(res.hit);
        } catch (err) {
          console.error('[Interact] handler failed', res.item.id, err);
        }
      }
    }

    this.autosaveTimer += dt;
    if (this.autosaveTimer >= 30) {
      this.autosaveTimer = 0;
      this.saveGame(true);
    }
  }

  updateHud() {
    if (this.mode !== 'playing' && this.mode !== 'paused' && this.mode !== 'panel') return;
    this.ui.updateHud({
      money: this.economy.balance,
      debt: this.economy.debt,
      day: this.dayCycle.day,
      time: this.dayCycle.timeString,
      phase: this.dayCycle.phase,
      queue: this.customers.queue.length,
      prompt: this.mode === 'playing' ? this.promptInfo.label : '',
      carry: { pid: this.carry.pid, count: this.carry.count }
    });
  }

  // ---------------------------------------------------------------- debug facade (QA)
  aimAt(x, y, z) {
    const eye = this.player.eyePosition();
    const dx = x - eye.x;
    const dy = y - eye.y;
    const dz = z - eye.z;
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(dy, Math.hypot(dx, dz));
    this.player.setLook(yaw, pitch);
  }

  debugAimSlot(shelfId, slotIdx) {
    const shelf = this.world.shelves.get(shelfId);
    if (!shelf) return null;
    const target = shelf.slotWorldPos(slotIdx);
    const info = shelf.slotInfo(slotIdx);
    const rot = shelf.group.rotation.y;
    const lx = info.sign * 1.35;
    const px = shelf.group.position.x + lx * Math.cos(rot);
    const pz = shelf.group.position.z - lx * Math.sin(rot);
    this.player.reset(px, pz, 0, 0);
    this.aimAt(target.x, target.y, target.z);
    return { shelfId, slotIdx, pos: target };
  }

  debugAimBin(pid) {
    const bin = this.world.storageBins.get(pid);
    if (!bin) return null;
    const rot = bin.rotY || 0;
    const fx = Math.sin(rot);
    const fz = Math.cos(rot);
    const px = bin.x + fx * 1.1;
    const pz = bin.z + fz * 1.1;
    this.player.reset(px, pz, 0, 0);
    this.aimAt(bin.x, bin.y, bin.z);
    return { pid, stand: { x: px, z: pz } };
  }

  buildDebug() {
    const g = this;
    return {
      teleport(x, z, yaw = 0, pitch = 0) {
        g.player.reset(x, z, yaw, pitch);
      },
      look(yaw, pitch) {
        g.player.setLook(yaw, pitch);
      },
      aimAt(x, y, z) {
        g.aimAt(x, y, z);
      },
      aimSlot(shelfId, slotIdx) {
        return g.debugAimSlot(shelfId, slotIdx);
      },
      aimBin(pid) {
        return g.debugAimBin(pid);
      },
      give(pid, n = 1) {
        return g.inventory.addStorage(pid, n);
      },
      setMoney(n) {
        g.economy.balance = n;
        g.economy.emit();
        return n;
      },
      skipMinutes(m) {
        g.dayCycle.minutes = Math.min(CONFIG.DAY_END_MIN, g.dayCycle.minutes + m);
        const h = g.dayCycle.hour;
        g.world.setTime(h);
        g._lastLightHour = h;
        if (g.dayCycle.minutes >= CONFIG.DAY_END_MIN && g.dayCycle.phase === 'open') {
          g.dayCycle.phase = 'closing';
          g.bus.emit('day:closing');
        }
      },
      spawnCustomer(opts = {}) {
        const cats = g.customers.unlockedCategories();
        const inStock = g.customers.shelvesInStock();
        const pool = PRODUCTS.filter((p) => cats.includes(p.cat) && inStock.has(p.id));
        const list = opts.list || (pool.length ? [{ pid: pool[0].id }] : null);
        return g.customers.spawn({ list, budget: opts.budget ?? 50000, name: opts.name, type: opts.type, look: opts.look });
      },
      prompt() {
        return g.promptInfo.label || '';
      },
      summary() {
        return {
          mode: g.mode,
          day: g.dayCycle.day,
          minutes: g.dayCycle.minutes,
          phase: g.dayCycle.phase,
          balance: g.economy.balance,
          debt: g.economy.debt,
          player: { x: g.player.pos.x, z: g.player.pos.z, yaw: g.player.yaw, pitch: g.player.pitch },
          carry: { pid: g.carry.pid, count: g.carry.count },
          storage: { ...g.inventory.storage },
          shelves: g.world.shelves.snapshot(),
          upgrades: [...g.upgrades.owned],
          customers: g.customers.list.length,
          queue: g.customers.queue.length,
          session: g.cashier.session ? { total: g.cashier.session.total, scanIdx: g.cashier.session.scanIdx, lines: g.cashier.session.lines.length } : null,
          deliveries: g.world.deliveryBoxes.length,
          doors: { entrance: g.world.doorOpen, back: g.world.backDoorOpen },
          staff: { worker: g.workerNpc.group.visible, cashier: g.cashierNpc.group.visible },
          traffic: g.world.traffic.length,
          parkedCars: 4,
          models: { ready: ModelLibrary.ready, food: ModelLibrary.models.size, chars: ModelLibrary.chars.size },
          gpu: g.gpuName,
          renderScale: g.engine.renderScale,
          calls: g.engine.renderer.info.render.calls,
          tris: g.engine.renderer.info.render.triangles
        };
      }
    };
  }
}
