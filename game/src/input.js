// Gobble Dash — keyboard and mouse input.
// Held keys are read every frame (jump, duck, dash); one-shot
// presses (start, restart, pause) are queued as flags and taken
// once by the loop, so a press between two frames is never lost
// and never counted twice. Clicks are reported with their canvas
// position so the loop can hit the on-screen buttons.

export const PRESS_START = 1;
export const PRESS_PAUSE = 2;

const JUMP_KEYS = new Set(['Space', 'ArrowUp', 'KeyW']);
const DUCK_KEYS = new Set(['ArrowDown', 'KeyS']);
const DASH_KEYS = new Set(['ShiftLeft', 'ShiftRight', 'KeyF']);
const START_KEYS = new Set(['Enter', 'Space']);
const PAUSE_KEYS = new Set(['KeyP', 'Escape']);

export function createInput(canvas) {
  const held = new Set();
  let presses = 0;
  let clicks = [];

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (JUMP_KEYS.has(event.code) || DUCK_KEYS.has(event.code) || DASH_KEYS.has(event.code)) {
      held.add(event.code);
      if (!event.repeat && START_KEYS.has(event.code)) presses |= PRESS_START;
      event.preventDefault();
    } else if (START_KEYS.has(event.code)) {
      if (!event.repeat) presses |= PRESS_START;
      event.preventDefault();
    } else if (PAUSE_KEYS.has(event.code)) {
      if (!event.repeat) presses |= PRESS_PAUSE;
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup.
  window.addEventListener('blur', () => {
    held.clear();
  });

  canvas.addEventListener('pointerdown', (event) => {
    clicks.push(canvasPoint(event));
    presses |= PRESS_START;
  });

  function anyHeld(keys) {
    for (const code of keys) if (held.has(code)) return true;
    return false;
  }

  return {
    /** The player's intent this frame: jump edge, duck hold, dash edge. */
    intent() {
      const jump = anyHeld(JUMP_KEYS);
      const duck = anyHeld(DUCK_KEYS);
      const dash = anyHeld(DASH_KEYS);
      return { jump, duck, dash };
    },
    /** One-shot presses since the last call, as PRESS_* flags. */
    takePresses() {
      const taken = presses;
      presses = 0;
      return taken;
    },
    /** Click positions since the last call, in canvas pixels. */
    takeClicks() {
      const taken = clicks;
      clicks = [];
      return taken;
    },
  };
}
