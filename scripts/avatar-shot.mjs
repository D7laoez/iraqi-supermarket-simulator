// One-off tight close-up of the woman avatar + basket. node scripts/avatar-shot.mjs closeup
import { chromium } from 'playwright-core';
import path from 'node:path';

const URL = process.argv[2] || 'http://127.0.0.1:5173/';
const OUT = path.resolve('qa-shots');
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--no-sandbox']
});
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto(URL, { waitUntil: 'load', timeout: 30000 });
await page.waitForFunction(() => window.__game && window.__game.mode === 'menu', null, { timeout: 40000 });
await page.click('[data-action="new-game"]');
await page.waitForFunction(() => window.__game.mode === 'playing', null, { timeout: 6000 });
const info = await page.evaluate(() => {
  const g = window.__game;
  g.customers.spawnEnabled = false;
  g.settings.quality = 'medium'; g.settings.shadows = false; g.settings.autoRes = false; g.applySettings();
  const b = g.customers.spawn({ type: 'normal', list: [{ pid: 'water' }], budget: 30000, name: 'woman', look: { type: 'woman', char: 'character-female-a', scale: 0.94 } });
  b.speed = 0;
  b.pos.set(0, 0, 5.0);
  b.heading = 0; b.facing = 0;
  b.path.length = 0; b.arrived = true; b.arriveHandled = true;
  b.update = function () { this._syncVisual(0.016); };
  b._syncVisual(0.016);
  window.__av = b;
  const av = b.avatar;
  return {
    basket: !!av.basket,
    basketWorld: av.basket ? av.basket.getWorldPosition(new (av.basket.position.constructor)()).toArray().map((v) => +v.toFixed(2)) : null,
    groupScale: av.group.scale.x,
    normScale: +av.normScale.toFixed(2),
    children: av.group.children.length,
    mixerTime: av.mixer ? +av.mixer.time.toFixed(2) : null
  };
});
console.log('avatar info:', JSON.stringify(info));
const shot = async (name, camX, camZ, yaw, pitch, aimX, aimZ, aimY) => {
  await page.evaluate(([cx, cz, yw, pt, ax, az, ay]) => {
    const g = window.__game;
    g.player.reset(cx, cz, yw, pt);
    g.aimAt(ax, ay, az);
  }, [camX, camZ, yaw, pitch, aimX, aimZ, aimY]);
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, name) });
};
await shot('44-woman-closeup-front.png', 0.0, 7.0, 0, -0.28, 0.0, 5.0, 0.85);
await shot('45-woman-closeup-right.png', -1.5, 6.4, -0.65, -0.3, -0.1, 5.0, 0.8);
console.log('errs:', JSON.stringify(errs));
await browser.close();
