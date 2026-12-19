// One-off: evening / night visual check on the production preview. node scripts/night-shot.mjs
import { chromium } from 'playwright-core';
import path from 'node:path';

const URL = process.argv[2] || 'http://127.0.0.1:4173/';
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
await page.waitForFunction(() => window.__game && window.__game.mode === 'menu', null, { timeout: 30000 });
await page.click('[data-action="new-game"]');
await page.waitForFunction(() => window.__game.mode === 'playing', null, { timeout: 6000 });
await page.evaluate(() => { window.__game.customers.spawnEnabled = false; });
const shot = async (name, hour, x, z, yaw, pitch) => {
  await page.evaluate(([h, px, pz, yw, pt]) => {
    const g = window.__game;
    g.world.setTime(h);
    g.world.shadowsDirty = true;
    g.player.reset(px, pz, yw, pt);
  }, [hour, x, z, yaw, pitch]);
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, name) });
};
await shot('30-dusk-outside.png', 19.0, 0, 5.4, 0, 0.03);
await shot('31-night-street.png', 21.5, -3.5, 2.3, -1.05, 0.02);
await shot('32-night-shopfront.png', 21.5, 0, 7.5, 0, 0.04);
await shot('33-night-inside.png', 21.5, 0.5, -3.4, 0.35, 0.0);
console.log('errs:', JSON.stringify(errs));
await browser.close();
