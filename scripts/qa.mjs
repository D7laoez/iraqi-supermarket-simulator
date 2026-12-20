// End-to-end headless QA for Iraqi Supermarket Simulator.
// Usage: node scripts/qa.mjs [url]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const URL = process.argv[2] || 'http://127.0.0.1:5173/';
const OUT = path.resolve('qa-shots');
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function expect(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--no-sandbox', '--autoplay-policy=no-user-gesture-required']
});
const ctx = await browser.newContext({ viewport: { width: 1024, height: 576 } });
const page = await ctx.newPage();
const consoleErrors = [];
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text());
});
page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));

const ev = (fn, arg) => page.evaluate(fn, arg);
const sleep = (ms) => page.waitForTimeout(ms);
const summary = () => ev(() => window.__dbg.summary());
const errs = () => ev(() => window.__errs);
const shot = (name) => page.screenshot({ path: path.join(OUT, name) });
async function waitFor(fn, timeout = 15000, arg) {
  try {
    await page.waitForFunction(fn, arg, { timeout });
    return true;
  } catch {
    return false;
  }
}
// Wait for n rendered animation frames so the simulation consumed the last action
async function settle(n = 3) {
  await ev((count) => new Promise((res) => {
    let i = 0;
    const f = () => {
      if (++i >= count) res();
      else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }), n);
}
async function pressE(times = 1, gap = 140) {
  for (let i = 0; i < times; i++) {
    await page.keyboard.press('KeyE');
    await settle(3);
    if (gap) await sleep(gap);
  }
}
async function aimSlot(shelfId, slotIdx) {
  await ev((a) => window.__dbg.aimSlot(a.shelfId, a.slotIdx), { shelfId, slotIdx });
  await settle(3);
  return ev(() => window.__dbg.prompt());
}
async function aimBin(pid) {
  await ev((p) => window.__dbg.aimBin(p), pid);
  await settle(3);
  return ev(() => window.__dbg.prompt());
}
async function aimAt(x, y, z) {
  await ev((p) => window.__dbg.aimAt(p.x, p.y, p.z), { x, y, z });
  await settle(3);
  return ev(() => window.__dbg.prompt());
}
async function teleport(x, z, yaw = 0, pitch = 0) {
  await ev((p) => window.__dbg.teleport(p.x, p.z, p.yaw, p.pitch), { x, z, yaw, pitch });
  await settle(2);
}

// ---------------------------------------------------------------- 1. boot / menu
await page.goto(URL, { waitUntil: 'load', timeout: 30000 });
await waitFor(() => window.__game && window.__game.mode === 'menu', 30000);
expect('boot: menu mode', (await summary()).mode === 'menu');
expect('boot: no js errors', (await errs()).length === 0, JSON.stringify(await errs()));
expect('menu: continue disabled without save', await ev(() => document.getElementById('btn-continue').disabled));
const menuCalls = await ev(() => ({ calls: window.__game.engine.renderer.info.render.calls, vis: !document.getElementById('screen-menu').classList.contains('hidden') }));
expect('menu: canvas rendered', menuCalls.calls > 0, `draw calls ${menuCalls.calls}`);
// Low quality keeps software rendering fast in headless QA
await ev(() => {
  const g = window.__game;
  g.settings.quality = 'low';
  g.settings.shadows = false;
  g.applySettings();
});
await settle(2);
const fpsProbe = await ev(() => new Promise((res) => {
  let frames = 0;
  const t0 = performance.now();
  const f = () => {
    frames++;
    if (performance.now() - t0 > 1000) res(frames);
    else requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}));
console.log('headless low-quality fps ~', fpsProbe);

// ---------------------------------------------------------------- 2. new game
await page.click('[data-action="new-game"]');
await waitFor(() => window.__game.mode === 'playing', 5000);
let s = await summary();
expect('new game: playing', s.mode === 'playing');
expect('new game: start balance 500000', s.balance === 500000, String(s.balance));
expect('new game: day 1 at 8:00', s.day === 1 && s.phase === 'open', `day ${s.day} min ${s.minutes}`);
expect('new game: hud visible', await ev(() => !document.getElementById('hud').classList.contains('hidden')));
expect('new game: seeded storage', Object.values(s.storage).reduce((a, b) => a + b, 0) === 22 * 6, `total ${Object.values(s.storage).reduce((a, b) => a + b, 0)}`);
const worldInfo = await ev(() => {
  const g = window.__game;
  return {
    bins: g.world.storageBins.size,
    binInst: !!g.world.binInstances,
    binItem: !!g.world.interactables.find((i) => i.id === 'bins'),
    traffic: g.world.traffic.length,
    carCols: g.world.colliders.boxes.filter((b) => b.tag === 'car').length,
    bdoor: g.world.backDoorOpen,
    interactables: g.world.interactables.length
  };
});
expect('world: 40 instanced storage bins behind one interactable', worldInfo.bins === 40 && worldInfo.binInst && worldInfo.binItem, JSON.stringify(worldInfo));
expect('street: 2 moving cars + 4 parked car colliders', worldInfo.traffic === 2 && worldInfo.carCols === 4, JSON.stringify(worldInfo));
expect('doors: backroom service door starts closed', worldInfo.bdoor === false);
const modelsInfo = await ev(() => {
  const g = window.__game;
  const m = window.__dbg.summary().models;
  const carMesh = g.world.traffic[0]?.mesh;
  const v = g.productRenderer.visual('water');
  return { ...m, carMatMap: !!carMesh?.material?.map, carTris: carMesh?.geometry?.attributes?.position?.count || 0, prodMatMap: !!v?.mat?.map, prodVerts: v?.geo?.attributes?.position?.count || 0, fit: v?.fit };
});
expect('models: Kenney pack loaded (30 food/car + 10 characters)', modelsInfo.ready === true && modelsInfo.food === 30 && modelsInfo.chars === 10, JSON.stringify(modelsInfo));
expect('models: cars and products render Kenney meshes with palette textures', modelsInfo.carMatMap && modelsInfo.carTris > 1000 && modelsInfo.prodMatMap && modelsInfo.prodVerts > 100, JSON.stringify(modelsInfo));
await shot('10-new-game.png');
// Keep the scripted part deterministic: no natural walk-ins until the dedicated spawn check
await ev(() => { window.__game.customers.spawnEnabled = false; });

// ---------------------------------------------------------------- 3. movement + collision
const p0 = (await summary()).player;
await page.keyboard.down('KeyW');
await sleep(1200);
await page.keyboard.up('KeyW');
await settle(2);
const p1 = (await summary()).player;
expect('movement: W walks forward', p1.z < p0.z - 0.5, `z ${p0.z.toFixed(2)} -> ${p1.z.toFixed(2)}`);
await teleport(-8.0, -1.5, Math.PI / 2, 0);
await page.keyboard.down('KeyW');
await sleep(2000);
await page.keyboard.up('KeyW');
await settle(2);
const p2 = (await summary()).player;
expect('collision: left wall stops player', p2.x <= -8.5 && p2.x >= -8.66, `x=${p2.x.toFixed(3)}`);
await teleport(0, 2.4, 0, 0);
await page.keyboard.down('ShiftLeft');
await page.keyboard.down('KeyW');
await sleep(1000);
await page.keyboard.up('KeyW');
await page.keyboard.up('ShiftLeft');
await settle(2);
const p3 = (await summary()).player;
expect('movement: shift run is faster', 2.4 - p3.z > 2.0, `moved ${(2.4 - p3.z).toFixed(2)}m in 1.0s`);
expect('debug facade present', await ev(() => typeof window.__dbg.aimSlot === 'function'));

// ---------------------------------------------------------------- 4. door
await teleport(0, -1.3, Math.PI, 0);
let prompt = await aimAt(0, 1.2, 0.05);
expect('door: prompt shown', prompt.includes('إغلاق باب'), prompt);
const hudPrompt = await ev(() => document.getElementById('prompt-text').textContent);
expect('door: prompt in HUD', hudPrompt === prompt, hudPrompt);
await pressE(1);
expect('door: E closes door', await ev(() => window.__game.world.doorOpen === false));
prompt = await aimAt(0, 1.2, 0.05);
expect('door: closed prompt asks to open', prompt.includes('فتح باب'), prompt);
await pressE(1);
expect('door: E reopens door', await ev(() => window.__game.world.doorOpen === true));

// ---------------------------------------------------------------- 4b. backroom service door
await teleport(0, -11.0, 0, 0);
prompt = await aimAt(0, 1.1, -12.0);
expect('back door: prompt to open', prompt.includes('فتح باب المخزن'), prompt);
await pressE(1);
expect('back door: opens with E', await ev(() => window.__game.world.backDoorOpen === true));
await sleep(700);
expect('back door: passage free when open', await ev(() => !window.__game.world.colliders.blocked(0, -12, 0.3)));
await page.keyboard.down('KeyW');
await sleep(1600);
await page.keyboard.up('KeyW');
await settle(2);
let bdPos = (await summary()).player;
expect('back door: player walks through into the backroom', bdPos.z < -12.3, `z=${bdPos.z.toFixed(2)}`);
await ev(() => { const g = window.__game; g.player.reset(0, -13.2, Math.PI, 0); g.aimAt(0, 1.1, -12.0); });
await settle(3);
prompt = await ev(() => window.__dbg.prompt());
expect('back door: prompt to close from inside', prompt.includes('إغلاق باب المخزن'), prompt);
await pressE(1);
expect('back door: closes again', await ev(() => window.__game.world.backDoorOpen === false));
await sleep(700);
expect('back door: blocks passage when closed', await ev(() => window.__game.world.colliders.blocked(0, -12, 0.3)));

// ---------------------------------------------------------------- 5. storage bin -> shelf -> back
prompt = await aimBin('water');
expect('bin: prompt to take water', prompt.includes('أخذ') && prompt.includes('ماء'), prompt);
await pressE(1);
s = await summary();
expect('bin: carry 6 water', s.carry.pid === 'water' && s.carry.count === 6, JSON.stringify(s.carry));
expect('bin: storage decremented to 0', (s.storage.water || 0) === 0, String(s.storage.water || 0));

prompt = await aimSlot('g_drinks', 0);
expect('shelf: prompt to place water', prompt.includes('وضع') && prompt.includes('ماء'), prompt);
await pressE(4, 60);
s = await summary();
const slot0 = s.shelves.g_drinks[0];
expect('shelf: 4 water placed in slot 0', slot0 && slot0.pid === 'water' && slot0.count === 4, JSON.stringify(slot0));
expect('shelf: carry left 2', s.carry.count === 2, JSON.stringify(s.carry));
prompt = await aimSlot('g_drinks', 0);
// carry has 2 water and slot is full -> prompt says slot full OR placement refused; press E must not exceed 4
await pressE(1, 60);
s = await summary();
expect('shelf: full slot refuses (count stays 4)', s.shelves.g_drinks[0].count === 4 && s.carry.count === 2, JSON.stringify({ slot: s.shelves.g_drinks[0], carry: s.carry }));
await aimSlot('g_drinks', 1);
await pressE(2, 60);
s = await summary();
expect('shelf: slot 1 holds 2 water', s.shelves.g_drinks[1] && s.shelves.g_drinks[1].count === 2, JSON.stringify(s.shelves.g_drinks[1]));
expect('shelf: hands empty after placing', s.carry.count === 0, JSON.stringify(s.carry));
const inst = await ev(() => window.__game.productRenderer.totalInstances);
expect('shelf: instanced product visuals = 6', inst === 6, String(inst));
await shot('11-shelf-stocked.png');

prompt = await aimSlot('g_drinks', 1);
expect('shelf: prompt to pick up from slot 1', prompt.includes('التقاط'), prompt);
await pressE(1);
s = await summary();
expect('shelf: picked up 2 water back', s.carry.pid === 'water' && s.carry.count === 2 && s.shelves.g_drinks[1] === null, JSON.stringify(s.carry));
await aimSlot('g_drinks', 1);
await pressE(2, 60);
s = await summary();
expect('shelf: re-placed 2 water', s.shelves.g_drinks[1] && s.shelves.g_drinks[1].count === 2, JSON.stringify(s.shelves.g_drinks[1]));

prompt = await aimBin('cola');
expect('bin: prompt to take cola', prompt.includes('أخذ') && prompt.includes('كولا'), prompt);
await pressE(1);
prompt = await aimSlot('g_drinks', 0);
expect('shelf: occupied slot refuses different product', prompt.includes('تحتوي'), prompt);
await pressE(1, 60);
s = await summary();
expect('shelf: slot 0 unchanged after refusal', s.shelves.g_drinks[0] && s.shelves.g_drinks[0].count === 4 && s.carry.pid === 'cola', JSON.stringify(s.shelves.g_drinks[0]));
await aimSlot('g_drinks', 2);
await pressE(1, 60);
s = await summary();
expect('shelf: cola placed on empty slot 2', s.shelves.g_drinks[2] && s.shelves.g_drinks[2].pid === 'cola', JSON.stringify(s.shelves.g_drinks[2]));

// ---------------------------------------------------------------- 6. suppliers
await page.keyboard.press('KeyB');
await waitFor(() => window.__game.ui.activePanel === 'suppliers', 4000);
expect('suppliers: panel opens with B', await ev(() => window.__game.ui.activePanel === 'suppliers' && window.__game.mode === 'panel'));
await page.click('button[data-action="cart-plus"][data-id="water"][data-n="10"]');
await page.click('button[data-action="cart-plus"][data-id="bread"][data-n="10"]');
await page.click('button[data-action="cart-plus"][data-id="bread"][data-n="10"]');
await sleep(200);
const cart = await ev(() => ({ total: window.__game.suppliers.cartTotal(), items: window.__game.suppliers.cartItems() }));
expect('suppliers: cart total computed', cart.total === 6500, JSON.stringify(cart));
await shot('12-suppliers.png');
await page.click('[data-action="place-order"]');
await sleep(300);
s = await summary();
expect('suppliers: order paid', s.balance === 500000 - 6500, `balance ${s.balance}`);
expect('suppliers: delivery box spawned per supplier', s.deliveries === 2, `boxes ${s.deliveries}`);
await page.keyboard.press('KeyQ');
await waitFor(() => window.__game.mode === 'playing', 4000);
expect('suppliers: Q closes panel back to playing', (await summary()).mode === 'playing');

const boxCount = await ev(() => window.__game.world.deliveryBoxes.length);
for (let i = 0; i < boxCount; i++) {
  const b = await ev(() => {
    const m = window.__game.world.deliveryBoxes[0].mesh;
    return { x: m.position.x, y: m.position.y, z: m.position.z };
  });
  await teleport(b.x, b.z + 1.15, 0, 0);
  prompt = await aimAt(b.x, b.y, b.z);
  expect('delivery: prompt to open box', prompt.includes('فتح صندوق'), prompt);
  await pressE(1);
}
s = await summary();
expect('delivery: unpacked into storage', (s.storage.water || 0) === 10 && (s.storage.bread || 0) === 26, `water ${s.storage.water} bread ${s.storage.bread} (26 = 6 seeded + 20 ordered)`);
expect('delivery: boxes cleared', s.deliveries === 0, String(s.deliveries));

// ---------------------------------------------------------------- 7. customer -> manual checkout
const cust = await ev(() => {
  const c = window.__dbg.spawnCustomer({ list: [{ pid: 'water' }], budget: 50000, name: 'زبون اختبار', type: 'normal' });
  c.speed = 4.5;
  return { id: c.id, name: c.name, type: c.type, char: c.avatar.char, hasMixer: !!c.avatar.mixer, basket: !!c.avatar.basket, cart: !!c.avatar.cart, children: c.avatar.group.children.length };
});
expect('customers: spawned', !!cust.id, JSON.stringify(cust));
expect('customers: Kenney rigged avatar (GLB + AnimationMixer + basket)', cust.type === 'normal' && !!cust.char && cust.hasMixer && cust.basket, JSON.stringify(cust));
const family = await ev(() => {
  const c = window.__game.customers.spawn({ type: 'family', list: [{ pid: 'water' }, { pid: 'cola' }], budget: 20000, name: 'عائلة اختبار' });
  c.speed = 0; // hold still for inspection
  return { id: c.id, type: c.type, cart: !!c.avatar.cart, kids: c.avatar.group.children.length };
});
expect('customers: family shopper pushes a trolley', family.type === 'family' && family.cart, JSON.stringify(family));
const reached = await waitFor(() => window.__game.customers.frontCustomer() !== null, 30000);
expect('customers: walked to register', reached, await ev(() => JSON.stringify({ q: window.__game.customers.queue.length, st: window.__game.customers.list.map((c) => c.state) })));
await shot('13-queue.png');

await teleport(3.6, -3.05, 0, 0);
prompt = await aimAt(3.6, 1.3, -2.05);
expect('cashier: register prompt', prompt.includes('بدء المحاسبة'), prompt);
await pressE(1);
await waitFor(() => window.__game.ui.activePanel === 'cashier', 4000);
expect('cashier: panel opens', await ev(() => window.__game.ui.activePanel === 'cashier' && window.__game.cashier.session !== null));
await sleep(200);
await shot('14-cashier.png');
let sess = (await summary()).session;
expect('cashier: session total = 250', sess && sess.total === 250, JSON.stringify(sess));
await page.keyboard.press('KeyE');
await settle(3);
sess = (await summary()).session;
expect('cashier: E scans the line', sess && sess.scanIdx === 1, JSON.stringify(sess));
await page.keyboard.press('Enter');
await settle(4);
s = await summary();
expect('cashier: payment added revenue', s.balance === 500000 - 6500 + 250, `balance ${s.balance}`);
expect('cashier: session finished', s.session === null);
const revToday = await ev(() => ({ rev: window.__game.economy.today.revenue, items: window.__game.economy.today.items, sales: window.__game.economy.today.sales, sold: { ...window.__game.economy.today.productSold } }));
expect('economy: sale recorded', revToday.rev === 250 && revToday.items === 1 && revToday.sales === 1, JSON.stringify(revToday));
expect('economy: best-seller units tracked per product', revToday.sold.water === 1, JSON.stringify(revToday.sold));
const famList = await ev(() => window.__game.customers.list.length);
expect('customers: family member still in store (held for inspection)', famList >= 1, String(famList));
// remove the held family shopper so the queue stays deterministic
await ev(() => { const g = window.__game; const c = g.customers.list.find((x) => x.type === 'family'); if (c) g.customers.remove(c); });
await page.keyboard.press('KeyQ');
await waitFor(() => window.__game.mode === 'playing', 4000);
expect('cashier: Q closes panel to playing', (await summary()).mode === 'playing');

// ---------------------------------------------------------------- 8. upgrades
await ev(() => window.__dbg.setMoney(2000000));
const balSet = await ev(() => window.__game.economy.balance);
await page.keyboard.press('KeyU');
await waitFor(() => window.__game.ui.activePanel === 'upgrades', 4000);
await shot('15-upgrades.png');
for (const id of ['extra_shelves', 'unlock_cleaning', 'worker', 'storage_expand']) {
  await page.click(`button[data-action="upgrade-buy"][data-id="${id}"]`);
  await sleep(200);
}
s = await summary();
for (const id of ['extra_shelves', 'unlock_cleaning', 'worker', 'storage_expand']) {
  expect(`upgrades: owned ${id}`, s.upgrades.includes(id), JSON.stringify(s.upgrades));
}
expect('upgrades: extra shelf built', await ev(() => !!window.__game.world.shelves.get('g_extra') && !!window.__game.world.interactables.find((i) => i.id === 'shelf:g_extra')));
expect('upgrades: cleaning shelf built', await ev(() => !!window.__game.world.shelves.get('g_cleaning')));
expect('upgrades: storage cap raised to 120', await ev(() => window.__game.inventory.storageCap === 120), String(await ev(() => window.__game.inventory.storageCap)));
expect('upgrades: worker NPC appears on the floor', await ev(() => window.__game.workerNpc.group.visible === true));
const cost = 60000 + 40000 + 90000 + 70000;
expect('upgrades: balance deducted', s.balance === balSet - cost, `balance ${s.balance} expected ${balSet - cost}`);
await page.keyboard.press('KeyQ');
await waitFor(() => window.__game.mode === 'playing', 4000);

const beforeWorker = await ev(() => ({ shelf: window.__game.inventory.totalShelf(), storage: window.__game.inventory.totalStorage() }));
await ev(() => window.__dbg.give('chips', 8));
const restocked = await waitFor((b) => window.__game.inventory.totalShelf() > b, 15000, beforeWorker.shelf);
expect('worker: restocks shelves from storage', restocked, `shelf units ${beforeWorker.shelf} -> ${await ev(() => window.__game.inventory.totalShelf())}`);
await sleep(2200);
await settle(3);
const afterWorker = await ev(() => ({ shelf: window.__game.inventory.totalShelf(), storage: window.__game.inventory.totalStorage() }));
expect('worker: stock conserved between storage and shelf', afterWorker.shelf > beforeWorker.shelf && afterWorker.shelf + afterWorker.storage === beforeWorker.shelf + beforeWorker.storage + 8, JSON.stringify({ beforeWorker, afterWorker }));

// ---------------------------------------------------------------- 8b. remaining upgrades (annex, fridges, decor, unlock, fast checkout)
await ev(() => window.__dbg.setMoney(3000000));
await page.keyboard.press('KeyU');
await waitFor(() => window.__game.ui.activePanel === 'upgrades', 4000);
for (const id of ['fridges', 'unlock_sweets', 'unlock_household', 'decor', 'fast_checkout', 'store_expand']) {
  await page.click(`button[data-action="upgrade-buy"][data-id="${id}"]`);
  await sleep(220);
}
const allOwned = (await summary()).upgrades;
for (const id of ['fridges', 'unlock_sweets', 'unlock_household', 'decor', 'fast_checkout', 'store_expand']) {
  expect(`upgrades: owned ${id}`, allOwned.includes(id), JSON.stringify(allOwned));
}
const up2 = await ev(() => {
  const g = window.__game;
  return {
    shelves: g.world.shelves.list().map((s) => s.id).sort(),
    decor: g.world.decorOn && g.world.decorGroup.visible,
    annexVisible: g.world.annexGroup.visible && g.world.rightWall.mesh.visible === false,
    annexCollidersOn: g.world.annexColliders.every((c) => c.enabled),
    wallOpen: !g.world.colliders.blocked(9, -4.0, 0.32),
    fastScan: g.cashier.scanInterval(),
    cap: g.inventory.storageCap
  };
});
expect('upgrades: fridges + sweets + household shelves built', ['f3', 'f4', 'g_sweets', 'w_household'].every((id) => up2.shelves.includes(id)), up2.shelves.join(','));
expect('upgrades: decor visible flag on', up2.decor);
expect('upgrades: annex opened (visual + colliders + wall removed)', up2.annexVisible && up2.annexCollidersOn && up2.wallOpen, JSON.stringify({ v: up2.annexVisible, c: up2.annexCollidersOn, open: up2.wallOpen }));
expect('upgrades: fast checkout interval 0.22', up2.fastScan === 0.22, String(up2.fastScan));
expect('upgrades: storage cap still 120 after buying more', up2.cap === 120);
await page.keyboard.press('KeyQ');
await waitFor(() => window.__game.mode === 'playing', 4000);
// walk into the annex through the opened right wall
await teleport(7.8, -4.0, -Math.PI / 2, 0);
await page.keyboard.down('KeyW');
await sleep(2600);
await page.keyboard.up('KeyW');
await settle(2);
const annexPos = (await summary()).player;
expect('upgrades: player walks into the annex', annexPos.x > 10.2, `x=${annexPos.x.toFixed(2)}`);
await teleport(12.3, -10.7, 0, 0);
await aimAt(10.3, 1.0, -6.4);
await sleep(200);
await shot('21-annex.png');
// place a product on the new annex shelf
prompt = await aimBin('cola');
await pressE(1);
prompt = await aimSlot('a1', 12);
expect('annex: shelf a1 accepts products', prompt.includes('وضع'), prompt);
await pressE(1, 60);
const a1slot = (await summary()).shelves.a1[12];
expect('annex: shelf a1 slot 12 filled', a1slot && a1slot.pid === 'cola', JSON.stringify(a1slot));
await ev(() => window.__game.carry.clear());

// ---------------------------------------------------------------- 9. end day
const balBeforeClose = (await summary()).balance;
await page.keyboard.press('Escape');
await waitFor(() => window.__game.mode === 'paused', 4000);
expect('pause: ESC pauses', (await summary()).mode === 'paused');
await shot('16-pause.png');
await page.click('[data-action="close-day"]');
await sleep(200);
await page.click('[data-action="confirm-yes"]');
await waitFor(() => window.__game.mode === 'report', 5000);
s = await summary();
expect('day end: report mode', s.mode === 'report' && s.phase === 'closing');
const rep = await ev(() => window.__game.lastReport);
expect('day end: rent+electricity+salary applied', rep.breakdown.rent === 15000 && rep.breakdown.electricity === 6000 && rep.breakdown.salaries === 12000, JSON.stringify(rep.breakdown));
expect('day end: balance includes fixed costs', Math.abs(rep.balance - (balBeforeClose - 21000 - 12000)) < 0.01, `balance ${rep.balance} expected ${balBeforeClose - 33000} net ${rep.net}`);
expect('day end: net profit math', Math.abs(rep.net - (rep.revenue - rep.expenses)) < 0.01, `rev ${rep.revenue} exp ${rep.expenses} net ${rep.net}`);
await sleep(900);
await shot('17-day-report.png');
await page.click('[data-action="next-day"]');
await waitFor(() => window.__game.mode === 'playing', 4000);
s = await summary();
expect('next day: day 2 starts 8:00', s.day === 2 && s.phase === 'open' && Math.round(s.minutes) === 480, `day ${s.day} min ${s.minutes}`);
expect('next day: history stored', (await ev(() => window.__game.economy.history.length)) === 1);

// ---------------------------------------------------------------- 10. auto cashier (hired)
await ev(() => window.__dbg.setMoney(2000000));
await page.keyboard.press('KeyU');
await waitFor(() => window.__game.ui.activePanel === 'upgrades', 4000);
await page.click('button[data-action="upgrade-buy"][data-id="cashier"]');
await sleep(250);
expect('upgrades: cashier NPC stands behind the counter', await ev(() => window.__game.cashierNpc.group.visible === true));
await page.keyboard.press('KeyQ');
await waitFor(() => window.__game.mode === 'playing', 4000);
await ev(() => {
  const g = window.__game;
  const sh = g.world.shelves.get('g_cleaning');
  const empty = sh.slots.indexOf(null);
  sh.slots[empty] = { pid: 'dish_soap', count: 4 };
  g.world.refreshProducts();
});
const beforeAuto = await ev(() => window.__game.economy.balance);
await ev(() => {
  const c = window.__dbg.spawnCustomer({ list: [{ pid: 'dish_soap' }], budget: 50000, name: 'زبون تلقائي' });
  c.speed = 4.5;
});
const autoServed = await waitFor((b) => window.__game.economy.balance > b, 40000, beforeAuto);
expect('auto cashier: serves customer without player', autoServed, `balance ${beforeAuto} -> ${await ev(() => window.__game.economy.balance)}`);

// ---------------------------------------------------------------- 11. natural walk-in + lighting at evening
await ev(() => window.__dbg.skipMinutes(125)); // day 2: 08:00 -> 10:05 (inside opening hours)
await ev(() => {
  const g = window.__game;
  g.customers.spawnEnabled = true;
  g.customers.spawnTimer = 0.1;
});
const naturalIn = await waitFor(() => window.__game.customers.list.length > 0, 15000);
expect('customers: natural walk-in spawns during open hours', naturalIn, `active ${await ev(() => window.__game.customers.list.length)}`);
await ev(() => { window.__game.customers.spawnEnabled = false; });
await ev(() => {
  const g = window.__game;
  g.settings.quality = 'medium';
  g.settings.shadows = true;
  g.applySettings();
});
await ev(() => window.__dbg.skipMinutes(9 * 60 + 30)); // ~19:40 evening
await settle(4);
const light = await ev(() => {
  const w = window.__game.world;
  return { sun: w.allLights.sun.intensity, store: w.storeLights.map((l) => l.intensity), night: w._nightFactor };
});
expect('lighting: evening turns sun off and interior lights on', light.sun < 0.6 && Math.max(...light.store) > 15, JSON.stringify(light));
await shot('20-evening.png');
await ev(() => {
  const g = window.__game;
  g.settings.quality = 'low';
  g.settings.shadows = false;
  g.applySettings();
});

// ---------------------------------------------------------------- 12. save -> reload -> continue
s = await summary();
await ev(() => window.__game.saveGame(true));
const nonzero = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).filter(([, v]) => v > 0).sort()));
const saved = { storage: nonzero(s.storage), shelves: JSON.stringify(s.shelves.g_drinks), balance: s.balance, owned: s.upgrades.slice().sort().join(',') };
await page.reload({ waitUntil: 'load' });
await waitFor(() => window.__game && window.__game.mode === 'menu', 30000);
expect('reload: back at menu', (await ev(() => window.__game.mode)) === 'menu');
expect('reload: continue enabled', await ev(() => !document.getElementById('btn-continue').disabled));
await page.click('[data-action="continue-game"]');
await waitFor(() => window.__game.mode === 'playing', 8000);
await ev(() => {
  const g = window.__game;
  g.workerTimer = 999; // pause the worker timer so the restored snapshot is compared untouched
  g.customers.spawnEnabled = false;
});
await settle(2);
s = await summary();
expect('continue: balance restored', s.balance === saved.balance, `${s.balance} vs ${saved.balance}`);
expect('continue: day restored', s.day === 2, String(s.day));
expect('continue: upgrades restored', s.upgrades.slice().sort().join(',') === saved.owned, s.upgrades.join(','));
expect('continue: storage restored', nonzero(s.storage) === saved.storage, `${nonzero(s.storage)} vs ${saved.storage}`);
expect('continue: shelf slots restored', JSON.stringify(s.shelves.g_drinks) === saved.shelves, JSON.stringify(s.shelves.g_drinks));
expect('continue: upgraded shelves rebuilt', await ev(() => !!window.__game.world.shelves.get('g_extra') && !!window.__game.world.shelves.get('g_cleaning')));
expect('continue: storage cap restored', await ev(() => window.__game.inventory.storageCap === 120));
expect('continue: no errors after reload', (await errs()).length === 0, JSON.stringify(await errs()));
await shot('18-continued.png');

// ---------------------------------------------------------------- 13. settings
await page.keyboard.press('Escape');
await waitFor(() => window.__game.mode === 'paused', 4000);
await page.click('#screen-pause [data-action="open-settings"]');
await waitFor(() => window.__game.ui.activePanel === 'settings', 4000);
await page.click('[data-action="set-quality"][data-q="high"]');
await sleep(300);
let st = await ev(() => ({ q: window.__game.engine.quality, sh: window.__game.engine.renderer.shadowMap.enabled }));
expect('settings: quality high applied', st.q === 'high' && st.sh === true, JSON.stringify(st));
await page.click('[data-action="toggle-shadows"]');
await sleep(300);
st = await ev(() => ({ sh: window.__game.engine.renderer.shadowMap.enabled, sun: window.__game.world.allLights.sun.castShadow }));
expect('settings: shadows toggle off', st.sh === false && st.sun === false, JSON.stringify(st));
await page.click('[data-action="set-fps"][data-v="30"]');
await sleep(200);
expect('settings: FPS cap 30 stored', await ev(() => window.__game.settings.fpsCap === 30), String(await ev(() => window.__game.settings.fpsCap)));
await page.click('[data-action="set-fps"][data-v="60"]');
await sleep(150);
await page.click('[data-action="toggle-autores"]');
await sleep(200);
expect('settings: adaptive resolution can be switched off', await ev(() => window.__game.settings.autoRes === false && window.__game.engine.renderScale === 1));
await page.click('[data-action="toggle-autores"]');
await sleep(200);
expect('settings: adaptive resolution switched back on', await ev(() => window.__game.settings.autoRes === true));
await shot('19-settings.png');
await page.click('#panel-content .panel-foot [data-action="settings-close"]');
await waitFor(() => window.__game.ui.activePanel === null, 4000);
expect('settings: closes back to pause', (await ev(() => window.__game.mode)) === 'paused');
await page.click('[data-action="resume"]');
await waitFor(() => window.__game.mode === 'playing', 4000);
expect('pause: resume returns to playing', (await summary()).mode === 'playing');
await ev(() => {
  const g = window.__game;
  g.settings.quality = 'low';
  g.settings.shadows = false;
  g.applySettings();
});

// ---------------------------------------------------------------- 14. clock-driven day close
await ev(() => window.__dbg.skipMinutes(24 * 60));
await waitFor(() => window.__game.mode === 'report', 6000);
expect('clock: passing 22:00 closes the day', (await summary()).mode === 'report');
expect('clock: day 2 report exists', (await ev(() => window.__game.lastReport.day)) === 2);

// ---------------------------------------------------------------- final error scan
const finalErrs = await errs();
const criticalConsole = consoleErrors.filter((e) => !/favicon/.test(e));
expect('no page errors during whole run', finalErrs.length === 0, JSON.stringify(finalErrs));
expect('no console errors during whole run', criticalConsole.length === 0, JSON.stringify(criticalConsole.slice(0, 5)));
const fin = await ev(() => window.__game.engine.renderer.info.render);
console.log('render info at end:', JSON.stringify({ calls: fin.calls, triangles: fin.triangles }));

fs.writeFileSync('qa-report.json', JSON.stringify({ results, consoleErrors: criticalConsole, pageErrors: finalErrs, renderInfo: fin, headlessFps: fpsProbe }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n==== ${results.length - failed.length}/${results.length} checks passed ====`);
if (failed.length) console.log('FAILED:\n' + failed.map((f) => ` - ${f.name} :: ${f.detail}`).join('\n'));
await browser.close();
process.exit(failed.length ? 1 : 0);
