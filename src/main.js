import { Game } from './core/Game.js';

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

const game = new Game(container, uiRoot);
window.__game = game;
window.__dbg = game.buildDebug();
game.start();
