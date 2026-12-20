import { Game } from './core/Game.js';
import { ModelLibrary } from './world/ModelLibrary.js';

const errs = [];
window.__errs = errs;
window.addEventListener('error', (e) => {
  errs.push(String(e.message || e.error || e));
});
window.addEventListener('unhandledrejection', (e) => {
  errs.push(`unhandledrejection: ${String(e.reason)}`);
});

const container = document.getElementById('game-root');
const uiRoot = document.getElementById('ui-root');
const loader = document.getElementById('boot-loader');
const bar = document.getElementById('boot-bar');
const note = document.getElementById('boot-note');

function setProgress(p) {
  if (bar) bar.style.width = `${Math.round(p * 100)}%`;
}

// Boot: load the local CC0 model pack first (fall back to procedural visuals on failure),
// then start the game. Keeps the first frame fast and avoids hitches during play.
async function boot() {
  setProgress(0.05);
  try {
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('model load timeout')), 20000));
    await Promise.race([ModelLibrary.load(setProgress), timeout]);
  } catch (e) {
    ModelLibrary.failed = true;
    errs.push(`models: ${String((e && e.message) || e)}`);
    console.warn('[models] load failed — using procedural fallback visuals', e);
  }
  setProgress(1);
  if (note) note.textContent = 'جاهز!';
  const game = new Game(container, uiRoot);
  window.__game = game;
  window.__dbg = game.buildDebug();
  game.start();
  if (loader) {
    loader.classList.add('done');
    setTimeout(() => loader.remove(), 600);
  }
}
boot();
