import './ui.css';
import { PRODUCTS, PRODUCT_MAP } from '../data/products.js';
import { UPGRADES, UPGRADE_MAP } from '../data/upgrades.js';
import { SUPPLIERS, SUPPLIER_MAP } from '../data/suppliers.js';
import { CONFIG } from '../core/config.js';

const fmt = (n) => Math.round(n).toLocaleString('en-US');

function qtyCtl(pid, qty) {
  return `<span class="qty-ctl">
    <button class="btn tiny" data-action="cart-minus" data-id="${pid}" data-n="10">-10</button>
    <button class="btn tiny" data-action="cart-minus" data-id="${pid}" data-n="1">-</button>
    <span class="qty-val">${qty}</span>
    <button class="btn tiny" data-action="cart-plus" data-id="${pid}" data-n="1">+</button>
    <button class="btn tiny" data-action="cart-plus" data-id="${pid}" data-n="10">+10</button>
  </span>`;
}

export class UIManager {
  constructor(root, audio) {
    this.root = root;
    this.audio = audio;
    this.game = null;
    this.actions = {};
    this.activePanel = null;
    this.settingsReturn = 'menu';
    this.supplierTab = 'all';
    this._confirmCb = null;
    this._hud = {};
    this._toastCount = 0;
    this.modalOpen = false;
  }

  build() {
    this.root.innerHTML = `
      <div id="loading">
        <div class="loader-ring"></div>
        <div class="loader-text">جاري تجهيز السوبرماركت...</div>
      </div>

      <div id="screen-menu" class="screen hidden">
        <div class="menu-card">
          <div class="menu-badge">🇮🇶 بغداد — الحي الشعبي</div>
          <h1 class="title-ar">محاكي السوبرماركت العراقي</h1>
          <div class="title-en">IRAQI SUPERMARKET SIMULATOR 3D</div>
          <div class="menu-sub">ابدأ بمتجر صغير برأس مال 500,000 دينار، عبّئ الرفوف، خدم الزبائن، وطوّر متجرك حتى يصبح أكبر سوبرماركت في الحي.</div>
          <div id="menu-continue-info" class="menu-meta hidden"></div>
          <button class="btn primary" data-action="new-game">🛒 لعبة جديدة</button>
          <button class="btn" data-action="continue-game" id="btn-continue">▶ متابعة اللعبة</button>
          <button class="btn ghost" data-action="open-settings">⚙ الإعدادات</button>
          <div class="menu-controls">
            <b>WASD</b> حركة · <b>Shift</b> جري · <b>E</b> تفاعل · <b>Tab</b> المخزون · <b>B</b> المجهزون · <b>U</b> الترقيات · <b>R</b> التقارير · <b>ESC</b> إيقاف
          </div>
        </div>
      </div>

      <div id="hud" class="hidden">
        <div id="hud-top">
          <div class="hud-group">
            <div class="chip" id="hud-time-chip"><span>📅</span><span id="hud-day">اليوم 1</span><span class="sep">·</span><span id="hud-time">8:00 ص</span></div>
            <div class="chip" id="hud-status-chip"><span class="dot" id="hud-dot"></span><span id="hud-phase">مفتوح</span></div>
          </div>
          <div class="hud-group">
            <div class="chip" id="hud-money-chip"><span>💵</span><span id="hud-money">0</span><span class="dim">د.ع</span></div>
            <div class="chip hidden" id="hud-debt-chip"><span>🧾</span><span id="hud-debt">0</span><span class="dim">دين</span></div>
            <div class="chip hidden" id="hud-queue"><span>🧍</span><span id="hud-queue-text">0</span></div>
          </div>
        </div>
        <div id="crosshair"></div>
        <div id="prompt"><kbd>E</kbd><span id="prompt-text"></span></div>
        <div id="carry-badge" class="chip hidden"><span id="carry-icon">📦</span><span class="carry-name" id="carry-name"></span><span class="carry-count" id="carry-count"></span></div>
        <div id="toasts"></div>
        <div id="hints">
          <span class="hint"><b>Tab</b> المخزون</span>
          <span class="hint"><b>B</b> المجهزون</span>
          <span class="hint"><b>U</b> الترقيات</span>
          <span class="hint"><b>R</b> التقارير</span>
          <span class="hint"><b>ESC</b> إيقاف</span>
        </div>
      </div>

      <div id="screen-pause" class="screen hidden">
        <div class="menu-card narrow">
          <h2 class="pause-title">⏸ اللعبة متوقفة</h2>
          <div id="pause-summary" class="pause-summary"></div>
          <button class="btn primary" data-action="resume">▶ متابعة اللعب</button>
          <button class="btn ghost" data-action="open-settings">⚙ الإعدادات</button>
          <button class="btn" data-action="manual-save">💾 حفظ اللعبة</button>
          <button class="btn" data-action="close-day">🌙 إغلاق المتجر وإنهاء اليوم</button>
          <button class="btn danger" data-action="to-menu">🏠 القائمة الرئيسية</button>
        </div>
      </div>

      <div id="panel-root" class="hidden">
        <div class="panel-backdrop" data-action="close-panel"></div>
        <div class="panel" id="panel-content"></div>
      </div>

      <div id="modal-root" class="hidden"></div>
    `;

    const $ = (id) => this.root.querySelector(id);
    this._hud = {
      loading: $('#loading'),
      menu: $('#screen-menu'),
      continueBtn: $('#btn-continue'),
      continueInfo: $('#menu-continue-info'),
      hud: $('#hud'),
      money: $('#hud-money'),
      moneyChip: $('#hud-money-chip'),
      debtChip: $('#hud-debt-chip'),
      debt: $('#hud-debt'),
      day: $('#hud-day'),
      time: $('#hud-time'),
      phase: $('#hud-phase'),
      phaseDot: $('#hud-dot'),
      queueChip: $('#hud-queue'),
      queueText: $('#hud-queue-text'),
      crosshair: $('#crosshair'),
      prompt: $('#prompt'),
      promptText: $('#prompt-text'),
      carryBadge: $('#carry-badge'),
      carryIcon: $('#carry-icon'),
      carryName: $('#carry-name'),
      carryCount: $('#carry-count'),
      toasts: $('#toasts'),
      pause: $('#screen-pause'),
      pauseSummary: $('#pause-summary'),
      panelRoot: $('#panel-root'),
      panelContent: $('#panel-content'),
      modalRoot: $('#modal-root')
    };
    this._bind();
  }

  hideLoading() {
    this._hud.loading?.classList.add('hidden');
  }

  _bind() {
    this.root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;
      if (this.audio && action !== 'close-panel') this.audio.play('ui');
      this._handleAction(action, el);
    });

    this.root.addEventListener('input', (e) => {
      const t = e.target;
      if (t.dataset.set === 'sensitivity') {
        const v = parseFloat(t.value);
        const label = this.root.querySelector('#sens-val');
        if (label) label.textContent = v.toFixed(1);
        this.actions.setSensitivity?.(v);
      } else if (t.dataset.set === 'volume') {
        const v = parseInt(t.value, 10) / 100;
        const label = this.root.querySelector('#vol-val');
        if (label) label.textContent = `${t.value}%`;
        this.actions.setVolume?.(v);
      }
    });
  }

  _handleAction(action, el) {
    const d = el.dataset;
    switch (action) {
      case 'new-game':
        if (this.actions.hasSave?.()) {
          this.confirm('بدء لعبة جديدة', 'سيتم مسح اللعبة المحفوظة والبدء من جديد برأس مال 500,000 د.ع. هل أنت متأكد؟', () => this.actions.newGame?.(), 'نعم، ابدأ من جديد');
        } else {
          this.actions.newGame?.();
        }
        break;
      case 'continue-game':
        this.actions.continueGame?.();
        break;
      case 'open-settings':
        this.actions.openPanel?.('settings');
        break;
      case 'resume':
        this.actions.resume?.();
        break;
      case 'manual-save':
        this.actions.save?.();
        break;
      case 'close-day':
        this.actions.requestCloseDay?.();
        break;
      case 'to-menu':
        this.confirm('القائمة الرئيسية', 'سيتم حفظ تقدمك الحالي تلقائياً قبل الخروج. متابعة؟', () => this.actions.toMenu?.(), 'نعم، القائمة الرئيسية');
        break;
      case 'close-panel':
      case 'panel-close':
      case 'settings-close':
        this.actions.closePanel?.();
        break;
      case 'next-day':
        this.actions.nextDay?.();
        break;
      case 'set-quality':
        this.actions.setQuality?.(d.q);
        break;
      case 'toggle-shadows':
        this.actions.toggleShadows?.();
        break;
      case 'toggle-mute':
        this.actions.toggleMute?.();
        break;
      case 'set-fps':
        this.actions.setFps?.(parseInt(d.v, 10) || 0);
        break;
      case 'toggle-autores':
        this.actions.toggleAutoRes?.();
        break;
      case 'upgrade-buy':
        this.actions.buyUpgrade?.(d.id);
        break;
      case 'supplier-tab':
        this.supplierTab = d.id;
        this.renderPanel(true);
        break;
      case 'cart-plus':
        this.actions.cartAdd?.(d.id, parseInt(d.n, 10) || 1);
        break;
      case 'cart-minus':
        this.actions.cartAdd?.(d.id, -(parseInt(d.n, 10) || 1));
        break;
      case 'cart-clear':
        this.actions.cartClear?.();
        break;
      case 'place-order':
        this.actions.placeOrder?.();
        break;
      case 'markup-up':
        this.actions.adjustMarkup?.(d.pid, 1);
        break;
      case 'markup-down':
        this.actions.adjustMarkup?.(d.pid, -1);
        break;
      case 'scan':
        this.actions.cashierScan?.();
        break;
      case 'pay':
        this.actions.cashierPay?.();
        break;
      case 'close-cashier':
        this.actions.closeCashier?.();
        break;
      case 'confirm-yes': {
        const cb = this._confirmCb;
        this.hideConfirm();
        cb?.();
        break;
      }
      case 'confirm-no':
        this.hideConfirm();
        break;
      case 'wipe-save':
        this.confirm('مسح الحفظ', 'سيتم حذف بيانات اللعبة المحفوظة نهائياً من هذا الجهاز. لا يمكن التراجع.', () => this.actions.wipeSave?.(), 'نعم، امسح الحفظ');
        break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------------- screens
  showMenu(meta) {
    this._hud.menu.classList.remove('hidden');
    this._hud.pause.classList.add('hidden');
    this._hud.hud.classList.add('hidden');
    if (meta) {
      this._hud.continueBtn.disabled = false;
      this._hud.continueInfo.classList.remove('hidden');
      this._hud.continueInfo.textContent = `آخر لعبة: اليوم ${meta.day} — الرصيد ${fmt(meta.balance)} د.ع`;
    } else {
      this._hud.continueBtn.disabled = true;
      this._hud.continueInfo.classList.add('hidden');
    }
    this.closePanel();
  }

  hideMenu() {
    this._hud.menu.classList.add('hidden');
  }

  showHud(show) {
    this._hud.hud.classList.toggle('hidden', !show);
  }

  setPause(show, summary) {
    this._hud.pause.classList.toggle('hidden', !show);
    if (show && summary) {
      this._hud.pauseSummary.innerHTML = `
        <span class="chip">📅 اليوم ${summary.day}</span>
        <span class="chip gold">💵 ${fmt(summary.money)} د.ع</span>
        <span class="chip">🧍 ${summary.queue} في الانتظار</span>`;
    }
  }

  toast(msg, type = 'ok', ms = 3200) {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    this._hud.toasts.appendChild(el);
    while (this._hud.toasts.children.length > 4) this._hud.toasts.firstChild.remove();
    setTimeout(() => el.remove(), ms);
  }

  confirm(title, text, onYes, yesLabel = 'تأكيد') {
    this._confirmCb = onYes;
    this._hud.modalRoot.innerHTML = `
      <div class="modal">
        <div class="modal-card">
          <h3>${title}</h3>
          <p>${text}</p>
          <div class="btn-row">
            <button class="btn danger" data-action="confirm-yes">${yesLabel}</button>
            <button class="btn" data-action="confirm-no">إلغاء</button>
          </div>
        </div>
      </div>`;
    this._hud.modalRoot.classList.remove('hidden');
  }

  hideConfirm() {
    this._confirmCb = null;
    this._hud.modalRoot.classList.add('hidden');
    this._hud.modalRoot.innerHTML = '';
  }

  // ---------------------------------------------------------------- HUD
  // DOM writes only when a displayed value actually changed (strings cached).
  updateHud(data) {
    const h = this._hud;
    const c = this._hudCache || (this._hudCache = {});
    if (c.money !== data.money) {
      c.money = data.money;
      h.money.textContent = fmt(data.money);
      h.moneyChip.classList.toggle('debt', data.debt > 0);
    }
    if (c.debt !== data.debt) {
      c.debt = data.debt;
      const has = data.debt > 0;
      h.debtChip.classList.toggle('hidden', !has);
      if (has) h.debt.textContent = fmt(data.debt);
    }
    if (c.day !== data.day) {
      c.day = data.day;
      h.day.textContent = `اليوم ${data.day}`;
    }
    if (c.time !== data.time) {
      c.time = data.time;
      h.time.textContent = data.time;
    }
    const openKey = data.phase === 'open' ? 1 : 0;
    if (c.phase !== openKey) {
      c.phase = openKey;
      h.phase.textContent = openKey ? 'المتجر مفتوح' : 'المتجر مغلق';
      h.phaseDot.classList.toggle('closed', !openKey);
    }
    if (c.queue !== data.queue) {
      c.queue = data.queue;
      h.queueChip.classList.toggle('hidden', !(data.queue > 0));
      if (data.queue > 0) h.queueText.textContent = `${data.queue} في الانتظار`;
    }
    const promptKey = data.prompt || '';
    if (c.prompt !== promptKey) {
      c.prompt = promptKey;
      h.prompt.style.display = promptKey ? 'flex' : 'none';
      h.promptText.textContent = promptKey;
      h.crosshair.classList.toggle('active', !!promptKey);
    }
    const carryKey = data.carry && data.carry.count > 0 ? `${data.carry.pid}|${data.carry.count}` : '';
    if (c.carry !== carryKey) {
      c.carry = carryKey;
      h.carryBadge.classList.toggle('hidden', !carryKey);
      if (carryKey) {
        const p = PRODUCT_MAP[data.carry.pid];
        h.carryIcon.textContent = p?.icon || '📦';
        h.carryName.textContent = p?.name || '';
        h.carryCount.textContent = `${data.carry.count}/${CONFIG.CARRY_CAP}`;
      }
    }
  }

  // ---------------------------------------------------------------- panels
  openPanel(name) {
    this.activePanel = name;
    this._hud.panelRoot.classList.remove('hidden');
    this.renderPanel();
  }

  closePanel() {
    this.activePanel = null;
    this._hud.panelRoot.classList.add('hidden');
    this._hud.panelContent.innerHTML = '';
  }

  renderPanel(keepScroll = false) {
    const name = this.activePanel;
    if (!name) return;
    const body = this._hud.panelContent.querySelector('.panel-body');
    const scrollTop = keepScroll && body ? body.scrollTop : 0;
    let html = '';
    switch (name) {
      case 'inventory': html = this._inventoryPanel(); break;
      case 'suppliers': html = this._suppliersPanel(); break;
      case 'upgrades': html = this._upgradesPanel(); break;
      case 'reports': html = this._reportsPanel(); break;
      case 'settings': html = this._settingsPanel(); break;
      case 'cashier': html = this._cashierPanel(); break;
      case 'dayreport': html = this._dayReportPanel(); break;
      default: html = '<div class="panel-body">—</div>';
    }
    this._hud.panelContent.innerHTML = html;
    if (keepScroll) {
      const nb = this._hud.panelContent.querySelector('.panel-body');
      if (nb) nb.scrollTop = scrollTop;
    }
  }

  _inventoryPanel() {
    const g = this.game;
    const inv = g.inventory;
    const owned = g.upgrades.owned;
    let rows = '';
    for (const cat of CONFIG.ALL_CATEGORIES) {
      const catProducts = PRODUCTS.filter((p) => p.cat === cat);
      const locked = !inv.isUnlocked(catProducts[0].id, owned);
      rows += `<tr class="cat-row"><td colspan="7">${CONFIG.CATEGORY_NAMES[cat]} ${locked ? '🔒 (يتطلب فتح القسم من الترقيات)' : ''}</td></tr>`;
      for (const p of catProducts) {
        const storage = inv.storageOf(p.id);
        const shelf = inv.shelfOf(p.id);
        const total = storage + shelf;
        const price = inv.unitPrice(p.id);
        const margin = price - p.buy;
        const markup = Math.round(inv.getMarkup(p.id) * 100);
        const markupLabel = markup === 0 ? 'أساسي' : markup > 0 ? `+${markup}%` : `${markup}%`;
        let pill = '<span class="pill ok">متوفر</span>';
        if (total === 0) pill = '<span class="pill out">نافد</span>';
        else if (shelf === 0) pill = '<span class="pill low">يحتاج تعبئة</span>';
        else if (shelf <= 2) pill = '<span class="pill low">رصيد الرف منخفض</span>';
        rows += `<tr class="${locked ? 'locked' : ''}">
          <td><span class="pname"><span class="picon">${p.icon}</span>${p.name}</span></td>
          <td class="num">${fmt(p.buy)}</td>
          <td><span class="qty-ctl">
            <button class="btn tiny" data-action="markup-down" data-pid="${p.id}">−</button>
            <span class="qty-val">${fmt(price)}</span>
            <button class="btn tiny" data-action="markup-up" data-pid="${p.id}">+</button>
            <span class="muted">(${markupLabel})</span>
          </span></td>
          <td class="num good">${fmt(margin)}</td>
          <td class="num">${storage}</td>
          <td class="num">${shelf}</td>
          <td>${pill}</td>
        </tr>`;
      }
    }
    return `
      <div class="panel-head">
        <h2>📦 المخزون والأسعار</h2>
        <span class="sub">غيّر الأسعار بالزر +/− — الزبائن يرفضون السعر إذا تجاوز +20% من السعر العادل</span>
        <button class="icon-btn" data-action="close-panel" title="إغلاق">✕</button>
      </div>
      <div class="panel-body">
        <div class="summary-row">
          <span class="chip">🏬 في المخزن: <b>${inv.totalStorage()}</b> وحدة</span>
          <span class="chip">🗄️ على الرفوف: <b>${inv.totalShelf()}</b> وحدة</span>
          <span class="chip">💰 قيمة المخزون: <b>${fmt(inv.stockValue())}</b> د.ع</span>
          <span class="chip">📦 سعة المخزن للمنتج: <b>${inv.storageCap}</b></span>
        </div>
        <table class="tbl">
          <thead><tr>
            <th>المنتج</th><th>سعر الشراء</th><th>سعر البيع (هامش)</th><th>الربح للوحدة</th><th>المخزن</th><th>الرف</th><th>الحالة</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="panel-foot">
        <span class="foot-info">الرصيد: <b class="gold">${fmt(g.economy.balance)} د.ع</b></span>
        <button class="btn small" data-action="close-panel">إغلاق (Tab)</button>
      </div>`;
  }

  _suppliersPanel() {
    const g = this.game;
    const sup = g.suppliers;
    const inv = g.inventory;
    const owned = g.upgrades.owned;
    const tab = this.supplierTab;
    const tabs = [`<button class="supplier-tab ${tab === 'all' ? 'active' : ''}" data-action="supplier-tab" data-id="all">📋 كل المنتجات</button>`]
      .concat(SUPPLIERS.map((s) => `<button class="supplier-tab ${tab === s.id ? 'active' : ''}" data-action="supplier-tab" data-id="${s.id}"><span class="mini-dot" style="background:${s.color}"></span>${s.emoji} ${s.name}</button>`))
      .join('');

    let rows = '';
    let shown = 0;
    for (const p of PRODUCTS) {
      if (!inv.isUnlocked(p.id, owned)) continue;
      const supplier = sup.supplierFor(p.id);
      if (tab !== 'all' && supplier.id !== tab) continue;
      shown++;
      const unit = sup.wholesale(p.id);
      const qty = sup.cart.get(p.id) || 0;
      const save = p.buy - unit;
      rows += `<tr>
        <td><span class="pname"><span class="picon">${p.icon}</span>${p.name}</span></td>
        <td class="muted">${CONFIG.CATEGORY_NAMES[p.cat]}</td>
        <td class="num">${fmt(p.buy)}</td>
        <td class="num good">${fmt(unit)}</td>
        <td class="num muted">${fmt(save)}</td>
        <td class="num">${inv.totalOf(p.id)}</td>
        <td>${qtyCtl(p.id, qty)}</td>
        <td class="num ${qty ? 'gold' : 'muted'}">${qty ? fmt(qty * unit) : '—'}</td>
      </tr>`;
    }
    if (shown === 0) rows = '<tr><td colspan="8"><div class="empty-note">لا توجد منتجات متاحة في هذا القسم — افتح القسم من شاشة الترقيات.</div></td></tr>';

    const cartItems = sup.cartItems();
    const total = sup.cartTotal();
    const cartRows = cartItems.length
      ? cartItems.map((it) => {
          const p = PRODUCT_MAP[it.pid];
          return `<tr>
            <td><span class="pname"><span class="picon">${p.icon}</span>${p.name}</span></td>
            <td class="num">${it.qty}</td>
            <td class="num">${fmt(it.unit)}</td>
            <td class="num gold">${fmt(it.total)}</td>
            <td>${qtyCtl(it.pid, it.qty)}</td>
          </tr>`;
        }).join('')
      : '<tr><td colspan="5"><div class="empty-note">السلة فارغة — أضف منتجات من القائمة أعلاه.</div></td></tr>';

    const canAfford = g.economy.balance >= total;
    const debtRoom = CONFIG.DEBT_LIMIT - g.economy.debt;
    const willBorrow = !canAfford && total - g.economy.balance <= debtRoom;
    const orderDisabled = cartItems.length === 0 || (!canAfford && !willBorrow);

    return `
      <div class="panel-head">
        <h2>🚚 المجهزون والطلبات</h2>
        <span class="sub">أسعار الجملة أرخص من سعر الشراء — الطلبية تصل فوراً إلى منطقة الاستلام في المخزن</span>
        <button class="icon-btn" data-action="close-panel" title="إغلاق">✕</button>
      </div>
      <div class="panel-body">
        <div class="summary-row">
          <span class="chip">💵 الرصيد: <b class="gold">${fmt(g.economy.balance)}</b> د.ع</span>
          <span class="chip">🧾 الدين: <b class="${g.economy.debt > 0 ? 'bad' : ''}">${fmt(g.economy.debt)}</b> / ${fmt(CONFIG.DEBT_LIMIT)} د.ع</span>
          <span class="chip">📦 سعة المخزن للمنتج: <b>${inv.storageCap}</b></span>
        </div>
        <div class="supplier-tabs">${tabs}</div>
        <table class="tbl">
          <thead><tr><th>المنتج</th><th>القسم</th><th>سعر الشراء</th><th>سعر الجملة</th><th>توفير</th><th>المتوفر لديك</th><th>الكمية المطلوبة</th><th>المجموع</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="cart-panel">
          <h3>🧺 سلة الطلبية</h3>
          <table class="tbl">
            <thead><tr><th>المنتج</th><th>الكمية</th><th>سعر الجملة</th><th>المجموع</th><th></th></tr></thead>
            <tbody>${cartRows}</tbody>
          </table>
        </div>
      </div>
      <div class="panel-foot">
        <span class="foot-info">إجمالي الطلبية: <b class="gold">${fmt(total)} د.ع</b> ${willBorrow ? `<span class="bad"> (سيُضاف ${fmt(total - g.economy.balance)} د.ع إلى الدين)</span>` : ''}</span>
        <div class="btn-row">
          <button class="btn small ghost" data-action="cart-clear" ${cartItems.length ? '' : 'disabled'}>إفراغ السلة</button>
          <button class="btn small primary" data-action="place-order" ${orderDisabled ? 'disabled' : ''}>✅ تأكيد الطلبية والدفع</button>
        </div>
      </div>`;
  }

  _upgradesPanel() {
    const g = this.game;
    const cards = UPGRADES.map((u) => {
      const owned = g.upgrades.has(u.id);
      const check = g.upgrades.canBuy(u.id, g.economy);
      return `<div class="card ${owned ? 'owned' : ''}">
        <div class="card-top"><span class="ic">${u.icon}</span><span class="card-title">${u.name}</span></div>
        <div class="card-desc">${u.desc}</div>
        <div class="card-effect">⚡ ${u.effect}</div>
        <div class="card-foot">
          <span class="cost">${owned ? '✓ مملوك' : `${fmt(u.cost)} د.ع`}</span>
          ${owned ? '' : `<button class="btn small primary" data-action="upgrade-buy" data-id="${u.id}" ${check.ok ? '' : 'disabled'} title="${check.ok ? '' : check.reason}">${check.ok ? 'شراء' : check.reason}</button>`}
        </div>
      </div>`;
    }).join('');
    return `
      <div class="panel-head">
        <h2>🛠️ ترقيات المتجر</h2>
        <button class="icon-btn" data-action="close-panel" title="إغلاق">✕</button>
      </div>
      <div class="panel-body">
        <div class="summary-row">
          <span class="chip">💵 الرصيد: <b class="gold">${fmt(g.economy.balance)}</b> د.ع</span>
          <span class="chip">🏬 مستوى المتجر: <b>${g.upgrades.has('store_expand') ? '2 — متجر موسّع' : '1 — متجر صغير'}</b></span>
          <span class="chip">👷 عامل: <b>${g.upgrades.has('worker') ? 'موجود' : 'لا'}</b></span>
          <span class="chip">🧑‍💼 كاشير: <b>${g.upgrades.has('cashier') ? 'موجود' : 'لا'}</b></span>
        </div>
        <div class="cards">${cards}</div>
      </div>
      <div class="panel-foot">
        <span class="foot-info">كل ترقية لها تأثير فعلي داخل المتجر</span>
        <button class="btn small" data-action="close-panel">إغلاق (U)</button>
      </div>`;
  }

  _reportsPanel() {
    const g = this.game;
    const eco = g.economy;
    const t = eco.today;
    const hist = [...eco.history].reverse();
    const best = eco.history.reduce((b, h) => (!b || h.net > b.net ? h : b), null);
    const histRows = hist.length
      ? hist.map((h) => `<tr>
          <td class="num">اليوم ${h.day}</td>
          <td class="num good">${fmt(h.revenue)}</td>
          <td class="num bad">${fmt(h.expenses)}</td>
          <td class="num ${h.net >= 0 ? 'good' : 'bad'}">${fmt(h.net)}</td>
          <td class="num">${h.items}</td>
          <td class="num">${h.sales}</td>
          <td class="num">${fmt(h.balance)}</td>
          <td class="num">${fmt(h.debt || 0)}</td>
        </tr>`).join('')
      : '<tr><td colspan="8"><div class="empty-note">لا توجد تقارير بعد — أغلق المتجر لإنهاء أول يوم.</div></td></tr>';
    const todayNet = t.revenue - t.expenses;
    const chipList = (list) => list.length
      ? list.map((it) => {
          const p = PRODUCT_MAP[it.pid];
          return `<span class="chip">${p?.icon || '📦'} ${p?.name || it.pid} <b class="gold">×${it.qty}</b></span>`;
        }).join('')
      : '<span class="dim">لا مبيعات بعد</span>';
    return `
      <div class="panel-head">
        <h2>📊 التقارير المالية</h2>
        <span class="sub">اليوم ${g.dayCycle.day}</span>
        <button class="icon-btn" data-action="close-panel" title="إغلاق">✕</button>
      </div>
      <div class="panel-body">
        <div class="summary-row">
          <span class="chip">💵 الرصيد: <b class="gold">${fmt(eco.balance)}</b></span>
          <span class="chip">🧾 الدين: <b>${fmt(eco.debt)}</b></span>
          <span class="chip">📈 إجمالي الإيرادات: <b class="good">${fmt(eco.totals.revenue)}</b></span>
          <span class="chip">📉 إجمالي المصروفات: <b class="bad">${fmt(eco.totals.expenses)}</b></span>
          <span class="chip">🛍️ المنتجات المباعة: <b>${eco.totals.items}</b></span>
          ${best ? `<span class="chip">🏆 أفضل يوم: <b>اليوم ${best.day} (${fmt(best.net)} د.ع)</b></span>` : ''}
        </div>
        <div class="summary-row">
          <span class="chip" style="background:transparent;border-color:transparent;color:var(--muted)">🔥 الأكثر مبيعاً اليوم:</span>
          ${chipList(eco.topProducts(t.productSold, 3))}
        </div>
        <div class="summary-row">
          <span class="chip" style="background:transparent;border-color:transparent;color:var(--muted)">⭐ الأكثر مبيعاً إجمالاً:</span>
          ${chipList(eco.topProducts(eco.totals.productSold, 3))}
        </div>
        <h3 style="margin:4px 0 8px;font-size:16px">اليوم الحالي (${g.dayCycle.day})</h3>
        <div class="report-lines">
          <div class="report-line"><span>إيرادات المبيعات</span><b class="good">${fmt(t.revenue)}</b></div>
          <div class="report-line"><span>مشتريات البضاعة</span><b class="bad">${fmt(t.supplier)}</b></div>
          <div class="report-line"><span>الترقيات</span><b class="bad">${fmt(t.upgrades)}</b></div>
          <div class="report-line"><span>عدد المبيعات / القطع</span><b>${t.sales} / ${t.items}</b></div>
          <div class="report-line"><span>صافي اليوم حتى الآن</span><b class="${todayNet >= 0 ? 'good' : 'bad'}">${fmt(todayNet)}</b></div>
        </div>
        <h3 style="margin:10px 0 8px;font-size:16px">سجل الأيام</h3>
        <table class="tbl">
          <thead><tr><th>اليوم</th><th>الإيرادات</th><th>المصروفات</th><th>صافي الربح</th><th>القطع</th><th>المبيعات</th><th>الرصيد</th><th>الدين</th></tr></thead>
          <tbody>${histRows}</tbody>
        </table>
      </div>
      <div class="panel-foot">
        <span class="foot-info">المصروفات اليومية: إيجار ${fmt(CONFIG.RENT_PER_DAY)} + كهرباء ${fmt(CONFIG.ELECTRICITY_PER_DAY)} + رواتب الموظفين</span>
        <button class="btn small" data-action="close-panel">إغلاق (R)</button>
      </div>`;
  }

  _settingsPanel() {
    const g = this.game;
    const s = g.settings;
    const qBtn = (q, label) => `<button class="${s.quality === q ? 'active' : ''}" data-action="set-quality" data-q="${q}">${label}</button>`;
    const fpsBtn = (v, label) => `<button class="${(s.fpsCap ?? 60) === v ? 'active' : ''}" data-action="set-fps" data-v="${v}">${label}</button>`;
    return `
      <div class="panel-head">
        <h2>⚙ الإعدادات</h2>
        <button class="icon-btn" data-action="close-panel" title="إغلاق">✕</button>
      </div>
      <div class="panel-body">
        <div class="set-row">
          <div><div class="set-label">جودة الرسومات</div><div class="set-desc">منخفضة للأجهزة الضعيفة (بدون ظلال وأضواء نقطية)، عالية للظلال والإضاءة الكاملة</div></div>
          <div class="seg">${qBtn('low', 'منخفضة')}${qBtn('medium', 'متوسطة')}${qBtn('high', 'عالية')}</div>
        </div>
        <div class="set-row">
          <div><div class="set-label">الظلال</div><div class="set-desc">ظلال الشمس تُحدَّث عند الحاجة فقط لتخفيف الحمل على المعالج</div></div>
          <div class="switch ${s.shadows ? 'on' : ''}" data-action="toggle-shadows" role="button" aria-label="تبديل الظلال"></div>
        </div>
        <div class="set-row">
          <div><div class="set-label">حد الإطارات (FPS)</div><div class="set-desc">تحديد 60 يريح المعالج والبطارية — اختر 30 للأجهزة الأقدم</div></div>
          <div class="seg">${fpsBtn(30, '30')}${fpsBtn(60, '60')}${fpsBtn(0, 'بلا حد')}</div>
        </div>
        <div class="set-row">
          <div><div class="set-label">دقة متكيفة (حماية الأداء)</div><div class="set-desc">تخفض دقة الرسم تلقائياً إذا بطُؤت الإطارات وترفعها عند تحسّنها</div></div>
          <div class="switch ${s.autoRes ? 'on' : ''}" data-action="toggle-autores" role="button" aria-label="تبديل الدقة المتكيفة"></div>
        </div>
        <div class="set-row">
          <div><div class="set-label">كرت الشاشة المكتشف</div><div class="set-desc">${g.gpuName ? String(g.gpuName).slice(0, 90) : 'غير معروف'} — إن كان مدمجاً (Intel) فأبقِ الجودة منخفضة والظلال مغلقة</div></div>
        </div>
        <div class="set-row">
          <div><div class="set-label">حساسية الماوس</div><div class="set-desc">سرعة دوران الكاميرا</div></div>
          <div style="display:flex;align-items:center;gap:10px">
            <input type="range" min="0.3" max="2.5" step="0.1" value="${s.sensitivity}" data-set="sensitivity" />
            <span id="sens-val" style="min-width:34px;text-align:center;font-weight:700">${Number(s.sensitivity).toFixed(1)}</span>
          </div>
        </div>
        <div class="set-row">
          <div><div class="set-label">مستوى الصوت</div><div class="set-desc">جميع المؤثرات والأصوات المحيطة</div></div>
          <div style="display:flex;align-items:center;gap:10px">
            <input type="range" min="0" max="100" step="5" value="${Math.round(s.volume * 100)}" data-set="volume" />
            <span id="vol-val" style="min-width:42px;text-align:center;font-weight:700">${Math.round(s.volume * 100)}%</span>
          </div>
        </div>
        <div class="set-row">
          <div><div class="set-label">كتم الصوت</div><div class="set-desc">إيقاف جميع الأصوات مؤقتاً</div></div>
          <div class="switch ${s.muted ? 'on' : ''}" data-action="toggle-mute" role="button" aria-label="كتم الصوت"></div>
        </div>
        <div class="set-row" style="border-bottom:none">
          <div><div class="set-label">بيانات اللعبة</div><div class="set-desc">حذف الحفظ المحلي نهائياً</div></div>
          <button class="btn small danger" data-action="wipe-save">🗑 مسح الحفظ</button>
        </div>
      </div>
      <div class="panel-foot">
        <span class="foot-info">تُحفظ الإعدادات تلقائياً</span>
        <button class="btn small primary" data-action="settings-close">رجوع</button>
      </div>`;
  }

  _cashierPanel() {
    const g = this.game;
    const s = g.cashier.session;
    if (!s) {
      return `
        <div class="panel-head"><h2>🧾 الكاشير</h2><button class="icon-btn" data-action="close-cashier">✕</button></div>
        <div class="panel-body"><div class="empty-note">لا يوجد زبون عند الصندوق حالياً.</div></div>
        <div class="panel-foot"><span class="foot-info"></span><button class="btn small" data-action="close-cashier">إغلاق (Q)</button></div>`;
    }
    const lines = s.lines.map((l, i) => {
      const p = PRODUCT_MAP[l.pid];
      const cls = l.scanned ? 'scanned' : i === s.scanIdx ? 'current' : '';
      return `<div class="cash-line ${cls}">
        <span class="ci"><span class="picon">${p.icon}</span>${p.name} <span class="dim">× ${l.qty}</span></span>
        <span class="cp">${l.scanned ? '✓ ' : ''}${fmt(l.price * l.qty)} د.ع</span>
      </div>`;
    }).join('');
    const done = g.cashier.allScanned();
    const queueLen = g.customers.queue.length;
    return `
      <div class="panel-head">
        <h2>🧾 الكاشير — مسح المنتجات</h2>
        <button class="icon-btn" data-action="close-cashier" title="إغلاق">✕</button>
      </div>
      <div class="panel-body">
        <div class="cash-wrap">
          <div class="cash-customer">الزبون: <b>${s.customerName}</b> · عدد القطع: <b>${s.itemCount}</b> ${queueLen > 1 ? `· <span class="gold">${queueLen - 1} في الانتظار بعده</span>` : ''}</div>
          <div class="cash-lines">${lines}</div>
          <div class="cash-total-row">
            <span class="label">المجموع (${s.scannedCount}/${s.itemCount} قطعة)</span>
            <span class="cash-total">${fmt(s.scannedTotal)} د.ع</span>
          </div>
        </div>
      </div>
      <div class="panel-foot">
        <div class="btn-row" style="flex:1">
          <button class="btn small primary" data-action="scan" ${done ? 'disabled' : ''}>🔫 مسح المنتج التالي (E / مسافة)</button>
          <button class="btn small ${done ? 'primary' : ''}" data-action="pay" ${done ? '' : 'disabled'}>💵 قبول الدفع (Enter)</button>
        </div>
        <button class="btn small ghost" data-action="close-cashier">إغلاق (Q)</button>
      </div>`;
  }

  _dayReportPanel() {
    const g = this.game;
    const r = g.lastReport;
    if (!r) return '<div class="panel-body">—</div>';
    const b = r.breakdown;
    const good = r.net >= 0;
    return `
      <div class="panel-head">
        <h2>🌙 تقرير نهاية اليوم ${r.day}</h2>
        <span class="sub">أُغلق المتجر — هذه حصيلة اليوم</span>
      </div>
      <div class="panel-body">
        <div class="report-hero">
          <div><div class="rh-label">صافي ربح اليوم</div><div class="rh-val ${good ? 'good' : 'bad'}">${fmt(r.net)} د.ع</div></div>
          <div><div class="rh-label">الرصيد بعد التسوية</div><div class="rh-val gold">${fmt(r.balance)} د.ع</div></div>
          <div><div class="rh-label">الدين المتبقي على المتجر</div><div class="rh-val ${r.debt > 0 ? 'bad' : ''}">${fmt(r.debt)} د.ع</div></div>
        </div>
        <div class="report-lines">
          <div class="report-line"><span>🧾 إيرادات المبيعات (${r.sales} عملية / ${r.items} قطعة)</span><b class="good">${fmt(r.revenue)}</b></div>
          <div class="report-line"><span>🚚 مشتريات البضاعة</span><b class="bad">${fmt(b.supplier)}</b></div>
          <div class="report-line"><span>🛠️ الترقيات</span><b class="bad">${fmt(b.upgrades)}</b></div>
          <div class="report-line"><span>🏠 إيجار المحل</span><b class="bad">${fmt(b.rent)}</b></div>
          <div class="report-line"><span>💡 الكهرباء والمولد</span><b class="bad">${fmt(b.electricity)}</b></div>
          <div class="report-line"><span>👷 رواتب الموظفين</span><b class="bad">${fmt(b.salaries)}</b></div>
          <div class="report-line"><span>🧾 سداد الديون</span><b class="bad">${fmt(b.debtRepay)}</b></div>
          <div class="report-line"><span>📦 إجمالي المصروفات</span><b class="bad">${fmt(r.expenses)}</b></div>
        </div>
        <div class="empty-note">💡 لا تنسَ تعبئة الرفوف من المخزن قبل بدء اليوم التالي — الزبائن يشترون فقط ما هو موجود على الرفوف.</div>
      </div>
      <div class="panel-foot">
        <span class="foot-info">الرصيد: <b class="gold">${fmt(g.economy.balance)} د.ع</b></span>
        <button class="btn primary" data-action="next-day">☀ بدء اليوم التالي (اليوم ${r.day + 1})</button>
      </div>`;
  }
}
