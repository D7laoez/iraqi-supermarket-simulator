// Quick visual smoke run: menu -> new game -> stock shelves -> teleports -> screenshots. Usage: node scripts/smoke.mjs [url]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const URL = process.argv[2] || 'http://127.0.0.1:5173/';
const OUT = process.env.SHOT_DIR || path.resolve('qa-shots');
fs.mkdirSync(OUT, { recursive: true });
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--no-sandbox']
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => consoleErrors.push(`[pageerror] ${e.message}`));
const ev = (fn, arg) => page.evaluate(fn, arg);
const settle = () => ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
const look = async (name) => { await settle(); await page.waitForTimeout(700); await page.screenshot({ path: path.join(OUT, name) }); };

await page.goto(URL, { waitUntil: 'load', timeout: 30000 });
await page.waitForFunction(() => window.__game && window.__game.mode === 'menu', null, { timeout: 40000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(OUT, '01-menu.png') });
console.log('menu ok, errs:', await ev(() => window.__errs));

await page.click('[data-action="new-game"]');
await page.waitForFunction(() => window.__game.mode === 'playing', null, { timeout: 6000 });
await ev(() => {
  const g = window.__game;
  g.customers.spawnEnabled = false;
  g.settings.quality = 'medium';
  g.settings.shadows = true;
  g.settings.autoRes = false;
  g.applySettings();
  // Stock every shelf with its category products (3 slots each) so the product models show up
  const cats = { drinks: ['water', 'cola', 'orange_soda', 'juice', 'laban', 'tea', 'coffee', 'energy', 'yogurt_drink', 'soda_can'], food: ['bread', 'rice', 'oil', 'sugar', 'flour', 'eggs', 'tomato_paste', 'tuna', 'cheese', 'milk', 'lentils', 'chips'], cleaning: ['detergent', 'dish_soap', 'bleach', 'shampoo', 'tissue', 'garbage_bags'], sweets: ['chocolate', 'candy', 'biscuit', 'wafer', 'juice_small', 'icecream'], household: ['kettle', 'plate_set', 'light_bulb', 'sponge', 'hangers', 'fan'] };
  let k = 0;
  for (const sh of g.world.shelves.list()) {
    const pool = cats[sh.category] || cats.drinks;
    for (let i = 0; i < sh.slots.length; i++) {
      sh.slots[i] = { pid: pool[(i + k) % pool.length], count: 3 };
    }
    k++;
  }
  g.world.refreshProducts();
});
await look('02-street-outside.png');

await ev(() => { window.__game.player.reset(0, 11.5, 0, 0); });          // on the road looking at shop
await look('03-road-to-shop.png');
await ev(() => { window.__game.player.reset(-3.5, 2.2, -1.1, 0); });       // pavement looking along the road/cars
await look('04-pavement-cars.png');
await ev(() => { window.__game.player.reset(2.0, 8.5, 1.45, 0.0); });      // on the road close to parked cars
await look('04b-cars-closeup.png');
await ev(() => { window.__game.player.reset(0, -2.5, 0, 0); });          // inside entrance
await look('05-inside-entrance.png');
await ev(() => { window.__game.player.reset(-0.9, -5.6, 1.35, -0.16); }); // aisle looking at stocked drinks shelf
await look('06-aisle-drinks.png');
await ev(() => { window.__game.player.reset(0.9, -7.2, -1.35, -0.16); }); // aisle looking at stocked food shelf
await look('06b-aisle-food.png');
await ev(() => { window.__game.player.reset(0, -13.6, Math.PI, 0); });    // backroom looking back toward the service door
await look('07-backroom-door.png');

// characters: spawn a normal + woman + kid + family in front of camera
await ev(() => {
  const g = window.__game;
  window.__c1 = g.customers.spawn({ type: 'family', list: [{ pid: 'water' }], budget: 30000, name: 'عائلة' });
  window.__c2 = g.customers.spawn({ type: 'normal', list: [{ pid: 'cola' }], budget: 30000, name: 'زبون', look: { type: 'woman', char: 'character-female-a', scale: 0.94 } });
  window.__c3 = g.customers.spawn({ type: 'kid', list: [{ pid: 'water' }], budget: 5000, name: 'طفل', look: { type: 'kid', char: 'character-male-c', scale: 0.66 } });
  window.__c1.speed = 0; window.__c2.speed = 0; window.__c3.speed = 0; // hold them on the pavement for the photos
});
await page.waitForTimeout(800);
await ev(() => { const c = window.__c1; const g = window.__game; g.player.reset(c.pos.x - 0.15, c.pos.z + 3.0, 0, -0.1); g.aimAt(c.pos.x, 1.0, c.pos.z); });
await look('09-customer-family.png');
await ev(() => { const c = window.__c2; const g = window.__game; g.player.reset(c.pos.x + 1.6, c.pos.z + 1.8, 0.55, -0.08); g.aimAt(c.pos.x, 1.0, c.pos.z); });
await look('10-customer-woman.png');
await ev(() => { const c = window.__c3; const g = window.__game; g.player.reset(c.pos.x + 0.2, c.pos.z + 1.4, 0, -0.02); g.aimAt(c.pos.x, 0.6, c.pos.z); });
await look('11-customer-kid.png');
await ev(() => { const g = window.__game; g.player.reset(-1.0, 5.2, 0.25, -0.02); g.aimAt(0.3, 1.1, 2.4); });
await look('08-customers.png');
await ev(() => { window.__c1.speed = 1.05; window.__c2.speed = 1.2; window.__c3.speed = 1.25; });

// hold a product in hand to check the carried model
await ev(() => { const g = window.__game; g.player.reset(1.2, -4.0, 0.6, -0.1); g.carry.add('water', 3); });
await look('11b-carry-product.png');

console.log('summary:', JSON.stringify(await ev(() => {
  const s = window.__dbg.summary();
  return { mode: s.mode, calls: s.calls, tris: s.tris, traffic: s.traffic, models: s.models, renderScale: s.renderScale };
})));
console.log('errs:', await ev(() => window.__errs));
console.log('console:', consoleErrors.slice(0, 10));
await browser.close();
