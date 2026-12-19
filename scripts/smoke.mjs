// Quick visual smoke run: menu -> new game -> teleports -> screenshots. Usage: node scripts/smoke.mjs [url]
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
await page.waitForFunction(() => window.__game && window.__game.mode === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(OUT, '01-menu.png') });
console.log('menu ok, errs:', await ev(() => window.__errs));

await page.click('[data-action="new-game"]');
await page.waitForFunction(() => window.__game.mode === 'playing', null, { timeout: 6000 });
await ev(() => { const g = window.__game; g.customers.spawnEnabled = false; });
await look('02-street-outside.png');

await ev(() => { window.__game.player.reset(0, 11.5, 0, 0); });          // on the road looking at shop
await look('03-road-to-shop.png');
await ev(() => { window.__game.player.reset(-3.5, 2.2, -1.1, 0); });       // pavement looking along the road/cars
await look('04-pavement-cars.png');
await ev(() => { window.__game.player.reset(0, -2.5, 0, 0); });          // inside entrance
await look('05-inside-entrance.png');
await ev(() => { window.__game.player.reset(4.1, -4.6, 0.35, -0.05); });  // aisle looking at shelves/counter
await look('06-aisle.png');
await ev(() => { window.__game.player.reset(0, -13.6, Math.PI, 0); });    // backroom looking back toward the service door
await look('07-backroom-door.png');

// characters: spawn a family + normal + kid in front of camera and stock a shelf so they walk
await ev(() => {
  const g = window.__game;
  const sh = g.world.shelves.get('g_drinks');
  sh.slots[0] = { pid: 'water', count: 4 };
  sh.slots[1] = { pid: 'cola', count: 4 };
  g.world.refreshProducts();
  window.__c1 = g.customers.spawn({ type: 'family', list: [{ pid: 'water' }], budget: 30000, name: 'عائلة' });
  window.__c2 = g.customers.spawn({ type: 'normal', list: [{ pid: 'cola' }], budget: 30000, name: 'زبون' });
  window.__c3 = g.customers.spawn({ type: 'kid', list: [{ pid: 'water' }], budget: 5000, name: 'طفل' });
});
await page.waitForTimeout(2500);
await ev(() => { window.__game.player.reset(-1.0, 1.2, 0.35, 0.0); window.__dbg.aimAt(-0.2, 1.0, -2.5); });
await look('08-customers.png');
await ev(() => { const c = window.__c1; c.speed = 0; window.__game.player.reset(c.pos.x + 0.2, c.pos.z + 2.4, 0, -0.08); window.__dbg.aimAt(c.pos.x, 1.05, c.pos.z); });
await look('09-customer-closeup.png');
await ev(() => { const c = window.__c2; c.speed = 0; window.__game.player.reset(c.pos.x + 0.2, c.pos.z + 2.2, 0, -0.08); window.__dbg.aimAt(c.pos.x, 1.1, c.pos.z); });
await look('10-customer-man.png');
await ev(() => { const c = window.__c3; c.speed = 0; window.__game.player.reset(c.pos.x + 0.2, c.pos.z + 1.8, 0, -0.05); window.__dbg.aimAt(c.pos.x, 0.9, c.pos.z); });
await look('11-customer-kid.png');

// door close + backroom door open close-ups
await ev(() => { const g = window.__game; g.world.setDoor(false); g.player.reset(0, 2.6, 0, 0); g.aimAt(0, 1.4, 0); });
await look('12-door-closed.png');
await ev(() => { const g = window.__game; g.world.setDoor(true); g.world.setBackDoor(true); g.player.reset(0.0, -10.2, 0, -0.02); g.aimAt(0, 1.3, -12); });
await look('13-backdoor-open.png');

console.log('summary:', JSON.stringify(await ev(() => {
  const s = window.__dbg.summary();
  return { mode: s.mode, calls: s.calls, tris: s.tris, traffic: s.traffic, renderScale: s.renderScale };
})));
console.log('errs:', await ev(() => window.__errs));
console.log('console:', consoleErrors.slice(0, 10));
await browser.close();
