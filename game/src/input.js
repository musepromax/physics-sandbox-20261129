// Gravity Forge's input: mouse and keyboard. The loop polls this every
// frame; one-shot presses are queued as flags and taken once, so a press
// between two frames is never lost and never counted twice.
import { FIELD, TOOLS, TOOLBAR } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESET = 4;
export const ACTION_CLEAR = 8;
export const ACTION_WIND = 16;
export const ACTION_HELP = 32;
export const ACTION_MUTE = 64;
export const ACTION_BACK = 128;
export const ACTION_UP = 256;
export const ACTION_DOWN = 512;

const TOOL_KEYS = new Map(TOOLS.map((t) => [t.key, t.id]));

/** Convert a client point to field coordinates through the canvas box. */
function toField(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
  const ox = (rect.width - FIELD.width * scale) / 2;
  const oy = (rect.height - FIELD.height * scale) / 2;
  return {
    x: (clientX - rect.left - ox) / scale,
    y: (clientY - rect.top - oy) / scale,
  };
}

function toolbarHit(x, y) {
  if (y < TOOLBAR.y || y > TOOLBAR.y + TOOLBAR.height) return null;
  for (let i = 0; i < TOOLS.length; i += 1) {
    const bx = TOOLBAR.x + i * (TOOLBAR.button + TOOLBAR.gap);
    if (x >= bx && x <= bx + TOOLBAR.button) return TOOLS[i].id;
  }
  return null;
}

export function createInput(canvas) {
  const mouse = { x: FIELD.width / 2, y: 200, down: false, pressed: false, released: false, dragX: 0, dragY: 0, dragging: false };
  let actions = 0;
  let tool = 'box';
  let wheelDelta = 0;

  function press(event) {
    const p = toField(canvas, event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    const hit = toolbarHit(p.x, p.y);
    if (hit) {
      tool = hit;
      return;
    }
    mouse.down = true;
    mouse.pressed = true;
    mouse.dragX = p.x;
    mouse.dragY = p.y;
    mouse.dragging = false;
  }

  function move(event) {
    const p = toField(canvas, event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    if (mouse.down && Math.hypot(p.x - mouse.dragX, p.y - mouse.dragY) > 6) mouse.dragging = true;
  }

  function release(event) {
    const p = toField(canvas, event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = false;
    mouse.released = true;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (TOOL_KEYS.has(event.key)) {
      tool = TOOL_KEYS.get(event.key);
    }
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM;
    else if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    else if (event.code === 'KeyR') actions |= ACTION_RESET;
    else if (event.code === 'KeyC') actions |= ACTION_CLEAR;
    else if (event.code === 'KeyW') actions |= ACTION_WIND;
    else if (event.code === 'KeyH') actions |= ACTION_HELP;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
    else if (event.code === 'Backspace') actions |= ACTION_BACK;
    else if (event.code === 'ArrowUp') actions |= ACTION_UP;
    else if (event.code === 'ArrowDown') actions |= ACTION_DOWN;
    else return;
    event.preventDefault();
  });
  canvas.addEventListener('pointerdown', press);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', release);
  canvas.addEventListener('wheel', (event) => {
    wheelDelta += event.deltaY;
    event.preventDefault();
  }, { passive: false });
  // A key released while the tab is hidden never sends keyup: let go of the
  // mouse when the window blurs.
  window.addEventListener('blur', () => {
    mouse.down = false;
    mouse.dragging = false;
  });

  return {
    mouse,
    tool() {
      return tool;
    },
    setTool(id) {
      tool = id;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeMouse() {
      const taken = { pressed: mouse.pressed, released: mouse.released, dragging: mouse.dragging, down: mouse.down, x: mouse.x, y: mouse.y, dragX: mouse.dragX, dragY: mouse.dragY };
      mouse.pressed = false;
      mouse.released = false;
      return taken;
    },
    takeWheel() {
      const taken = wheelDelta;
      wheelDelta = 0;
      return taken;
    },
  };
}
