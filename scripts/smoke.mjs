// Quick visual smoke run: menu -> new game -> screenshots. Usage: node scripts/smoke.mjs [url]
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
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') consoleErrors.push(`[${m.type()}] ${m.text()}`);
});
page.on('pageerror', (e) => consoleErrors.push(`[pageerror] ${e.message}`));

await page.goto(URL, { waitUntil: 'load', timeout: 30000 });
await page.waitForFunction(() => window.__game && window.__game.mode === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(OUT, '01-menu.png') });
console.log('menu ok, errs:', await page.evaluate(() => window.__errs));

// start new game through the real button
await page.click('[data-action="new-game"]');
await page.waitForTimeout(2000);
console.log('mode after new game:', await page.evaluate(() => window.__game.mode));
await page.screenshot({ path: path.join(OUT, '02-start-outside.png') });

// teleport inside, look at aisle
await page.evaluate(() => {
  const g = window.__game;
  g.player.reset(0, -2.5, 0, 0);
});
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '03-inside-entrance.png') });

await page.evaluate(() => {
  const g = window.__game;
  g.player.reset(-4.1, -4.6, 0.25, -0.05);
});
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '04-aisle.png') });

await page.evaluate(() => {
  const g = window.__game;
  g.player.reset(0, -14.0, 0, 0);
});
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '05-backroom.png') });

console.log('summary:', JSON.stringify(await page.evaluate(() => {
  const s = window.__dbg.summary();
  return { mode: s.mode, calls: s.calls, tris: s.tris, balance: s.balance, day: s.day };
})));
console.log('errs:', await page.evaluate(() => window.__errs));
console.log('console:', consoleErrors.slice(0, 20));
await browser.close();
