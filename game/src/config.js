// Gravity Forge: every tuning number, colour and tool in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Downward acceleration, px/s^2. A gravity well bends this: see engine.js. */
export const GRAVITY = 1400;

/** How far apart two particles may be and still weld when a part is placed. */
export const WELD_RADIUS = 16;

/** A part resting slower than this (px/s) counts as settled. */
export const SETTLE_SPEED = 24;

export const PALETTE = {
  skyTop: '#1d2b4a',
  skyBottom: '#0e1424',
  sun: '#ffd97a',
  cloud: '#ffffff',
  hillFar: '#1a2440',
  hillNear: '#16203a',
  groundTop: '#5d8a4a',
  ground: '#4a3423',
  groundDark: '#3a2a1c',
  panel: '#202839',
  panelEdge: '#39415a',
  text: '#eef1f5',
  muted: '#9aa3b5',
  accent: '#ffb454',
  wood: '#b07a3e',
  woodDark: '#7d5527',
  woodEdge: '#5e3f1c',
  steel: '#8fa3bd',
  steelDark: '#5d6f88',
  steelEdge: '#42506a',
  ball: '#e5534b',
  wheel: '#2b2f38',
  wheelHub: '#c8ccd4',
  balloon: '#ff5d8f',
  bomb: '#22242c',
  well: '#a55eea',
  wellCore: '#e3c8ff',
  star: '#ffd94d',
  flag: '#37d67a',
  danger: '#ff5d5d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** The build toolbar, in order. key selects it; count is the challenge budget
 *  (Infinity in Free Play). The twist of this game is the gravity well: it
 *  pulls everything nearby toward itself, so gravity does not have to point
 *  down. */
export const TOOLS = [
  { id: 'box', name: 'Wood Box', key: '1', color: PALETTE.wood, hint: 'Click to place. Snaps to nearby parts.' },
  { id: 'plank', name: 'Plank', key: '2', color: PALETTE.wood, hint: 'Drag a line to lay a plank.' },
  { id: 'steel', name: 'Steel Beam', key: '3', color: PALETTE.steel, hint: 'Heavy and strong. Click to place.' },
  { id: 'ball', name: 'Ball', key: '4', color: PALETTE.ball, hint: 'Bouncy. Click to drop one.' },
  { id: 'wheel', name: 'Wheel', key: '5', color: PALETTE.wheel, hint: 'Rolls. Click to drop one.' },
  { id: 'balloon', name: 'Balloon', key: '6', color: PALETTE.balloon, hint: 'Floats up. Lifts what it is tied to.' },
  { id: 'bomb', name: 'Bomb', key: '7', color: PALETTE.bomb, hint: 'Click it to blow it up. Breaks wood.' },
  { id: 'well', name: 'Gravity Well', key: '8', color: PALETTE.well, hint: 'Pulls everything nearby toward itself.' },
  { id: 'grab', name: 'Grab', key: '9', color: PALETTE.accent, hint: 'Drag parts around with the mouse.' },
  { id: 'erase', name: 'Erase', key: '0', color: PALETTE.danger, hint: 'Click a part to remove it.' },
];

/** Toolbar layout, in field coordinates. */
export const TOOLBAR = { x: 16, y: 12, button: 56, gap: 8, height: 64 };

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'gravity-forge.best';
