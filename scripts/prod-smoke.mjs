// Production bundle smoke test: run against `npm run preview` (http://127.0.0.1:4173/).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const URL = process.argv[2] || 'http://127.0.0.1:4173/';
const OUT = path.resolve('qa-shots');
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const expect = (name, cond, detail = '') => {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--no-sandbox']
});
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const netFail = [];
const consoleErrors = [];
page.on('response', (r) => { if (r.status() >= 400) netFail.push(`${r.status()} ${r.url()}`); });
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));

await page.goto(URL, { waitUntil: 'load', timeout: 30000 });
await page.waitForFunction(() => window.__game && window.__game.mode === 'menu', null, { timeout: 30000 });
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(OUT, 'prod-01-menu.png') });
const menu = await page.evaluate(async () => {
  await document.fonts.ready;
  return {
    mode: window.__game.mode,
    fontCairo: document.fonts.check('700 16px Cairo'),
    fonts: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
    scripts: [...document.scripts].map((s) => s.src).filter(Boolean),
    errs: window.__errs
  };
});
expect('prod: menu loaded from bundle', menu.mode === 'menu');
expect('prod: Cairo font loaded locally', menu.fontCairo && menu.fonts.includes('Cairo'), JSON.stringify(menu.fonts));
expect('prod: hashed JS bundle referenced', menu.scripts.some((s) => /assets\/index-.*\.js/.test(s)), menu.scripts.join(','));
expect('prod: no page errors at boot', menu.errs.length === 0 && consoleErrors.length === 0, JSON.stringify({ errs: menu.errs, ce: consoleErrors }));

// new game in production bundle
await page.click('[data-action="new-game"]');
await page.waitForFunction(() => window.__game.mode === 'playing', null, { timeout: 5000 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, 'prod-02-start.png') });
const st = await page.evaluate(() => {
  const g = window.__game;
  g.customers.spawnEnabled = false;
  return { mode: g.mode, bal: g.economy.balance, calls: g.engine.renderer.info.render.calls, tris: g.engine.renderer.info.render.triangles, colliders: g.world.colliders.boxes.length, interactables: g.world.interactables.length, shelves: g.world.shelves.list().length };
});
expect('prod: new game starts', st.mode === 'playing' && st.bal === 500000, JSON.stringify(st));
const mInfo = await page.evaluate(() => {
  const g = window.__game;
  const s = window.__dbg.summary();
  return { models: s.models, gpu: s.gpu, loaderGone: !document.getElementById('boot-loader'), quality: g.settings.quality, shadows: g.settings.shadows, fpsCap: g.settings.fpsCap };
});
expect('prod: Kenney model pack loaded (30 food/car + 10 characters) and loader removed', mInfo.models.ready === true && mInfo.models.food === 30 && mInfo.models.chars === 10 && mInfo.loaderGone, JSON.stringify(mInfo));
console.log('gpu/profile:', JSON.stringify({ gpu: String(mInfo.gpu).slice(0, 60), quality: mInfo.quality, shadows: mInfo.shadows, fpsCap: mInfo.fpsCap }));
expect('prod: interactables wired (bins atlas + 2 doors + register + pc + panels + 4 shelves)', st.interactables === 10, `interactables ${st.interactables}`);
console.log('render stats (medium default, 1280x720 spawn):', JSON.stringify({ calls: st.calls, tris: st.tris }));

// repeated new-game memory plateau check
const mem = [];
for (let i = 0; i < 3; i++) {
  await page.evaluate(() => { window.__game.newGame(); });
  await page.waitForTimeout(400);
  mem.push(await page.evaluate(() => {
    const g = window.__game;
    return { geo: g.engine.renderer.info.memory.geometries, tex: g.engine.renderer.info.memory.textures, children: g.engine.scene.children.length, shelves: g.world.shelves.list().length };
  }));
}
console.log('memory after repeated newGame:', JSON.stringify(mem));
expect('prod: no geometry/shelf leak across new games', mem[2].geo <= mem[0].geo + 2 && mem[2].shelves === mem[0].shelves, JSON.stringify(mem));

// quick interaction in prod bundle: enter the shop & toggle door
await page.evaluate(() => {
  const g = window.__game;
  g.player.reset(0, -1.3, Math.PI, 0);
  g.aimAt(0, 1.2, 0.05);
});
await page.waitForTimeout(500);
const before = await page.evaluate(() => window.__game.world.doorOpen);
await page.keyboard.press('KeyE');
await page.waitForTimeout(600);
const after = await page.evaluate(() => window.__game.world.doorOpen);
expect('prod: interaction works (E toggles door)', before === true && after === false, `${before} -> ${after}`);

const errs = await page.evaluate(() => window.__errs);
expect('prod: zero page errors', errs.length === 0, JSON.stringify(errs));
expect('prod: zero console errors', consoleErrors.length === 0, JSON.stringify(consoleErrors.slice(0, 5)));
expect('prod: no failed network requests', netFail.length === 0, JSON.stringify(netFail));
await page.screenshot({ path: path.join(OUT, 'prod-03-playing.png') });
fs.writeFileSync('qa-prod-report.json', JSON.stringify({ results, mem, stats: st }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n==== prod: ${results.length - failed.length}/${results.length} checks passed ====`);
await browser.close();
process.exit(failed.length ? 1 : 0);
