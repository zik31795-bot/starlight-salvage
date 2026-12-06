// Keyboard and mouse, read as the game needs them: a thrust vector from
// WASD or the arrow keys, edge-triggered actions (scan held, harvest pressed,
// confirm, pause), and clicks in logical canvas coordinates.

import { VIEW } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_HARVEST = 4;

/** Listen on `canvas` and the window; call takeActions() once per frame. */
export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let click = null;

  const thrustKeys = {
    KeyW: [0, -1],
    ArrowUp: [0, -1],
    KeyS: [0, 1],
    ArrowDown: [0, 1],
    KeyA: [-1, 0],
    ArrowLeft: [-1, 0],
    KeyD: [1, 0],
    ArrowRight: [1, 0],
  };

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyH') actions |= ACTION_HARVEST;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    // Logical view coordinates, matching what the renderer draws in.
    click = {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  });

  return {
    /** The keyboard thrust vector, each component -1..1, normalised. */
    thrust() {
      let x = 0;
      let y = 0;
      for (const code of keys) {
        const vector = thrustKeys[code];
        if (vector) {
          x += vector[0];
          y += vector[1];
        }
      }
      const len = Math.hypot(x, y);
      if (len > 1) {
        x /= len;
        y /= len;
      }
      return { x, y };
    },
    /** True while E is held down: the scan key. */
    scanHeld() {
      return keys.has('KeyE');
    },
    /** One-shot actions since the last takeActions() call. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last click in logical canvas coordinates, consumed on read. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
