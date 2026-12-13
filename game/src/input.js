// Input: mouse hover/click on tiles and buttons, full keyboard play.
// The game logic lives in main.js; this module only translates events.
import { BOARD_X, BOARD_Y, TILE_W, TILE_H, COLS, ROWS } from './config.js';

export function tileFromPixel(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE_W);
  const y = Math.floor((py - BOARD_Y) / TILE_H);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

export function attachInput(canvas, handlers) {
  const toCanvas = (ev) => {
    const r = canvas.getBoundingClientRect();
    return {
      px: (ev.clientX - r.left) * (canvas.width / r.width),
      py: (ev.clientY - r.top) * (canvas.height / r.height),
    };
  };
  canvas.addEventListener('mousemove', (ev) => {
    const { px, py } = toCanvas(ev);
    handlers.onHover(tileFromPixel(px, py), px, py);
  });
  canvas.addEventListener('click', (ev) => {
    const { px, py } = toCanvas(ev);
    handlers.onClick(tileFromPixel(px, py), px, py);
  });
  canvas.addEventListener('contextmenu', (ev) => { ev.preventDefault(); handlers.onCancel(); });

  window.addEventListener('keydown', (ev) => {
    const k = ev.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) ev.preventDefault();
    if (k === 'arrowup' || k === 'w') handlers.onCursor(0, -1);
    else if (k === 'arrowdown' || k === 's') handlers.onCursor(0, 1);
    else if (k === 'arrowleft' || k === 'a') handlers.onCursor(-1, 0);
    else if (k === 'arrowright' || k === 'd') handlers.onCursor(1, 0);
    else if (k === 'enter') handlers.onConfirm();
    else if (k === 'escape') handlers.onCancel();
    else if (k === ' ') handlers.onEndTurn();
    else if (k === 'q') handlers.onAbility();
    else if (k === 'm') handlers.onMute();
    else if (k === 'r') handlers.onRestart();
  });
}
