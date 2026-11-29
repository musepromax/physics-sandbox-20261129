// Gravity Forge: boot and the one loop. Input is read every frame, the
// world advances in fixed 1/60 s steps, and the renderer paints what is
// there. The game moves between title, play, paused, won and help screens.
//
// ?seed=N fixes the random stream. ?shot=cover|build|collapse|goal (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createEngine } from './engine.js';
import {
  createBall, createBalloon, createBomb, createBox, createPlank, createWell, createWheel,
  partAt, partCentre, removePart,
} from './parts.js';
import { LEVELS, levelById } from './levels.js';
import {
  ACTION_BACK, ACTION_CLEAR, ACTION_CONFIRM, ACTION_DOWN, ACTION_HELP, ACTION_MUTE,
  ACTION_PAUSE, ACTION_RESET, ACTION_UP, ACTION_WIND, createInput,
} from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const engine = createEngine(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

function readBest() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}') || {};
  } catch {
    return {};
  }
}

function saveBest(best) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Storage can be off: the best result then lasts this visit only.
  }
}

const world = {
  engine,
  parts: [],
  level: LEVELS[0],
  levelState: { parts: [], cart: null, flag: null, star: null, tower: null, crate: null },
  inventory: null,
  used: 0,
  mode: 'title',
  menuIndex: 0,
  best: readBest(),
  tool: 'box',
  mouse: { x: FIELD.width / 2, y: 200 },
  dragStart: null,
  grab: null,
  wonStars: 0,
  elapsed: 0,
  muted: false,
  toast: '',
  toastTime: 0,
  showGhost: true,
  windDir: 1,
};

function announce(message) {
  status.textContent = message;
}

function setToast(message) {
  world.toast = message;
  world.toastTime = 2.5;
}

function loadLevel(levelId) {
  engine.clear();
  const level = levelById(levelId);
  world.level = level;
  engine.state.ground = level.ground.map((g) => ({ ...g }));
  world.levelState = level.setup(engine);
  world.parts = [...world.levelState.parts];
  world.inventory = level.inventory ? { ...level.inventory } : null;
  world.used = 0;
  world.elapsed = 0;
  world.wonStars = 0;
  world.mode = 'play';
  world.tool = 'box';
  world.grab = null;
  world.dragStart = null;
  world.showGhost = true;
  announce(`${level.name}. ${level.goal}`);
}

function inventoryLeft(tool) {
  if (!world.inventory) return Infinity;
  return world.inventory[tool] ?? 0;
}

function spend(tool) {
  if (world.inventory) {
    if ((world.inventory[tool] ?? 0) <= 0) {
      setToast(`Out of ${tool}s — erase one to get it back.`);
      return false;
    }
    world.inventory[tool] -= 1;
  }
  world.used += 1;
  return true;
}

function refund(tool) {
  if (world.inventory) {
    world.inventory[tool] = (world.inventory[tool] ?? 0) + 1;
  }
  world.used = Math.max(0, world.used - 1);
}

/** Place one part of the current tool at a point. free skips the budget
 *  (screenshot scenes use it). Returns the part, or null. */
function placePart(kind, x, y, free = false) {
  if (!free && !spend(kind)) return null;
  let part = null;
  if (kind === 'box') part = createBox(engine, x, y, 46, 'wood');
  else if (kind === 'steel') part = createBox(engine, x, y, 46, 'steel');
  else if (kind === 'ball') part = createBall(engine, x, y);
  else if (kind === 'wheel') part = createWheel(engine, x, y);
  else if (kind === 'balloon') part = createBalloon(engine, x, y);
  else if (kind === 'bomb') part = createBomb(engine, x, y);
  else if (kind === 'well') part = createWell(engine, x, y);
  if (!part) return null;
  part.player = !free;
  world.parts.push(part);
  if (!free) audio.place();
  return part;
}

/** Lay a plank between two points. free skips the budget. */
function placePlank(x0, y0, x1, y1, free = false, material = 'wood') {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 24) return null;
  if (!free && !spend('plank')) return null;
  const part = createPlank(engine, x0, y0, x1, y1, material);
  part.player = !free;
  world.parts.push(part);
  if (!free) audio.place();
  return part;
}

function removeWorldPart(part) {
  removePart(engine, part);
  const i = world.parts.indexOf(part);
  if (i >= 0) world.parts.splice(i, 1);
}

function detonateBomb(part) {
  const p = part.p;
  if (!p) return;
  const hit = engine.explode(p.x, p.y, 180, 1000);
  for (const hp of hit) {
    if (hp.part && hp.part.kind === 'balloon' && !hp.part.popped) {
      popBalloon(hp.part);
    }
    if (hp.part && hp.part.kind === 'bomb' && hp.part !== part && hp.part.fuse === null) {
      hp.part.fuse = 0.15; // chain reaction, a blink later
    }
  }
  removeWorldPart(part);
  audio.boom();
}

function popBalloon(part) {
  if (part.popped) return;
  part.popped = true;
  const p = part.p;
  if (p) engine.burstSparks(p.x, p.y, 8, '#ff5d8f');
  removeWorldPart(part);
  audio.pop();
}

function clearPlayerParts() {
  for (const part of [...world.parts]) {
    if (part.player) {
      refund(part.kind === 'steel' ? 'steel' : part.kind);
      removeWorldPart(part);
    }
  }
  setToast('Cleared your parts.');
}

function stepWorld(dt) {
  // Bomb fuses tick down, then go off.
  for (const part of [...world.parts]) {
    if (part.kind === 'bomb' && part.fuse !== null) {
      part.fuse -= dt;
      if (part.fuse <= 0) detonateBomb(part);
    }
  }
  // Balloons pop when they are hit violently.
  for (const part of [...world.parts]) {
    if (part.kind === 'balloon' && !part.popped && part.p) {
      const p = part.p;
      const speed = Math.hypot(p.x - p.ox, p.y - p.oy) / dt;
      if (speed > 900) popBalloon(part);
    }
  }
  // Wheels spin as they roll.
  for (const part of world.parts) {
    if (part.kind === 'wheel' && part.p) {
      const p = part.p;
      const gy = engine.groundYAt(p.x);
      if (gy !== Infinity && p.y + p.r >= gy - 2) {
        part.spin = (part.spin ?? 0) + (p.x - p.ox) / p.r;
      }
    }
  }
  // The grab tool drags a whole part toward the mouse: the part moves
  // rigidly (each particle by the same step), and whatever is joined to
  // it — a cart's wheels on their axles, a crate on a balloon's string —
  // follows through the sticks. Dragging one particle of a heavy part
  // barely moves it; dragging the whole part hauls it.
  if (world.grab) {
    const part = world.grab;
    const c = partCentre(part);
    if (c) {
      const dx = (world.mouse.x - c.x) * 0.25;
      const dy = (world.mouse.y - c.y) * 0.25;
      for (const p of part.particles) {
        if (p.pin) continue;
        p.x += dx;
        p.y += dy;
        p.ox += dx;
        p.oy += dy;
      }
    }
  }
  engine.step(dt);
  world.elapsed += dt;
  if (world.toastTime > 0) {
    world.toastTime -= dt;
    if (world.toastTime <= 0) world.toast = '';
  }
  if (world.mode === 'play') {
    const result = world.level.checkWin({ ...world.levelState, used: world.used });
    if (result) {
      world.mode = 'won';
      world.wonStars = result.stars;
      const prev = world.best[world.level.id] ?? 0;
      if (result.stars > prev) {
        world.best[world.level.id] = result.stars;
        saveBest(world.best);
      }
      audio.win();
      announce(`Level complete! ${result.stars} of 3 stars.`);
    }
  }
}

function handleMouse() {
  const m = input.takeMouse();
  world.mouse.x = m.x;
  world.mouse.y = m.y;
  if (world.mode !== 'play') return;
  const tool = input.tool();
  world.tool = tool;
  if (tool === 'plank') {
    if (m.pressed) {
      world.dragStart = { x: m.x, y: m.y };
    } else if (m.released && world.dragStart) {
      const dx = m.x - world.dragStart.x;
      const dy = m.y - world.dragStart.y;
      if (Math.hypot(dx, dy) < 24) {
        // A short click lays a level plank where the player pointed.
        placePlank(m.x - 50, m.y, m.x + 50, m.y);
      } else {
        placePlank(world.dragStart.x, world.dragStart.y, m.x, m.y);
      }
      world.dragStart = null;
    }
    return;
  }
  if (tool === 'grab') {
    if (m.pressed) {
      const p = engine.particleAt(m.x, m.y, 30);
      if (p && !p.pin && p.part) world.grab = p.part;
    } else if (m.released) {
      world.grab = null;
    }
    return;
  }
  if (tool === 'erase') {
    if (m.pressed) {
      const part = partAt(engine, world.parts, m.x, m.y);
      if (part && part.player) {
        refund(part.kind === 'steel' ? 'steel' : part.kind);
        removeWorldPart(part);
        audio.click();
      } else if (part) {
        setToast('That part belongs to the level — build around it.');
      }
    }
    return;
  }
  if (m.pressed) {
    if (tool === 'bomb') {
      const part = partAt(engine, world.parts, m.x, m.y);
      if (part && part.kind === 'bomb' && part.fuse === null) {
        part.fuse = 0.8;
        audio.click();
        setToast('Fuse lit!');
        return;
      }
    }
    placePart(tool, m.x, m.y);
  }
}

function handleActions() {
  const actions = input.takeActions();
  if (actions & ACTION_MUTE) {
    world.muted = audio.toggleMute();
    setToast(world.muted ? 'Muted.' : 'Sound on.');
  }
  if (world.mode === 'title') {
    if (actions & ACTION_UP) {
      world.menuIndex = (world.menuIndex + LEVELS.length - 1) % LEVELS.length;
      audio.click();
    } else if (actions & ACTION_DOWN) {
      world.menuIndex = (world.menuIndex + 1) % LEVELS.length;
      audio.click();
    } else if (actions & ACTION_CONFIRM) {
      audio.unlock();
      loadLevel(LEVELS[world.menuIndex].id);
    } else if (actions & ACTION_HELP) {
      world.mode = 'help';
    }
    return;
  }
  if (world.mode === 'help') {
    if (actions & (ACTION_HELP | ACTION_CONFIRM | ACTION_PAUSE | ACTION_BACK)) {
      world.mode = 'play';
    }
    return;
  }
  if (world.mode === 'won') {
    if (actions & ACTION_CONFIRM) {
      const next = world.menuIndex + 1;
      if (next >= LEVELS.length) {
        world.mode = 'title';
        announce('Gravity Forge. Choose a level.');
      } else {
        world.menuIndex = next;
        loadLevel(LEVELS[next].id);
      }
    } else if (actions & ACTION_RESET) {
      loadLevel(world.level.id);
    } else if (actions & (ACTION_PAUSE | ACTION_BACK)) {
      world.mode = 'title';
      announce('Gravity Forge. Choose a level.');
    }
    return;
  }
  if (world.mode === 'paused') {
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
      world.mode = 'play';
      announce('Playing.');
    } else if (actions & ACTION_RESET) {
      loadLevel(world.level.id);
    } else if (actions & ACTION_BACK) {
      world.mode = 'title';
      announce('Gravity Forge. Choose a level.');
    }
    return;
  }
  // mode === 'play'
  if (actions & ACTION_PAUSE) {
    world.mode = 'paused';
    announce('Paused.');
  } else if (actions & ACTION_RESET) {
    loadLevel(world.level.id);
  } else if (actions & ACTION_CLEAR) {
    clearPlayerParts();
  } else if (actions & ACTION_WIND) {
    world.windDir *= -1;
    engine.gust(world.windDir);
    setToast(world.windDir > 0 ? 'Wind →' : '← Wind');
  } else if (actions & ACTION_HELP) {
    world.mode = 'help';
  } else if (actions & ACTION_BACK) {
    world.mode = 'title';
    announce('Gravity Forge. Choose a level.');
  }
}

function titleClick() {
  const m = input.takeMouse();
  if (!m.pressed) return;
  const top = 258 - 26;
  const rowH = 56;
  if (m.y >= top && m.y < top + LEVELS.length * rowH) {
    const index = Math.floor((m.y - top) / rowH);
    world.menuIndex = index;
    audio.unlock();
    loadLevel(LEVELS[index].id);
  } else {
    audio.unlock();
    loadLevel(LEVELS[world.menuIndex].id);
  }
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();
  announce('Gravity Forge. Choose a level, then press Space.');

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;
    if (world.mode === 'title') titleClick();
    else handleMouse();
    handleActions();
    if (world.mode === 'play') {
      while (accumulator >= STEP) {
        stepWorld(STEP);
        accumulator -= STEP;
        if (world.mode !== 'play') {
          accumulator = 0;
          break;
        }
      }
    } else {
      accumulator = 0;
      world.elapsed += dt;
    }
    renderer.draw(world);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && world.mode === 'play') {
      world.mode = 'paused';
      announce('Paused.');
    }
  });

  requestAnimationFrame(frame);
}

// The world's own placers, so screenshot scenes use the same code the
// player does.
world.loadLevel = loadLevel;
world.placePart = placePart;
world.placePlank = placePlank;
world.removePart = removeWorldPart;

if (shot) {
  // The build shot shows a plank being dragged; the others hide the ghost
  // preview so the frame is clean.
  world.showGhost = shot === 'build';
  stageShot(shot, world);
  let painted = 0;
  function paint() {
    renderer.draw(world);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
} else {
  runGame();
}
