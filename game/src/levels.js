// Gravity Forge's levels: one open sandbox and three challenges with a
// goal beyond free play. A level is data: its ground, its starting
// structures, what the player may place, and how winning is judged.
import { FIELD } from './config.js';
import { createBall, createBalloon, createBomb, createBox, createPlank, createWheel, partCentre } from './parts.js';

const FULL_GROUND = [{ x0: 0, x1: FIELD.width, y: FIELD.groundY }];

/** A cart: two wheels joined to a wooden body. It is one part per wheel
 *  plus the body, so it can fall apart if it is hit hard. */
function buildCart(engine, x, groundY) {
  const parts = [];
  const body = createBox(engine, x + 40, groundY - 52, 44, 'wood');
  const w1 = createWheel(engine, x + 14, groundY - 24);
  const w2 = createWheel(engine, x + 66, groundY - 24);
  parts.push(body, w1, w2);
  const b = body.particles;
  // One axle per wheel. (A second stick from the top corner to the wheel
  // would make a near-flat triangle — body edge 44 + axle 7 against a
  // 50 brace — and a flat triangle is unstable in a verlet solver: it
  // amplifies small errors until the cart flies apart.) The axle is
  // short, so a bump that moves the wheel a few pixels is a large strain
  // on it: its breakAt is generous, or the cart falls apart the first
  // time it rolls over a plank joint.
  engine.addStick(b[3], w1.p, { stiff: 1, breakAt: 8, solid: false });
  engine.addStick(b[2], w2.p, { stiff: 1, breakAt: 8, solid: false });
  return { parts, body };
}

/** A tower of stacked boxes, five wide at the base, tapering upward. */
function buildTower(engine, baseX, groundY) {
  const parts = [];
  const rows = [5, 4, 3, 2, 1];
  rows.forEach((count, row) => {
    const y = groundY - 23 - row * 46;
    for (let i = 0; i < count; i += 1) {
      const x = baseX + (i - (count - 1) / 2) * 48;
      parts.push(createBox(engine, x, y, 46, 'wood'));
    }
  });
  return parts;
}

export const LEVELS = [
  {
    id: 'free',
    name: 'Free Play',
    tagline: 'Build anything. Gravity wells bend the rules.',
    goal: 'No goal — just build. Try a tower, a bridge, a catapult.',
    ground: FULL_GROUND,
    platforms: [],
    inventory: null, // null means unlimited
    par: 0,
    setup(engine) {
      const parts = [];
      parts.push(...buildTower(engine, 300, FIELD.groundY));
      parts.push(createBall(engine, 620, 300));
      parts.push(createBall(engine, 700, 200));
      parts.push(createWheel(engine, 820, FIELD.groundY - 24));
      parts.push(createBalloon(engine, 1050, 300));
      return { parts, cart: null, flag: null, star: null, tower: null, crate: null };
    },
    checkWin() {
      return null; // free play never ends
    },
  },
  {
    id: 'bridge',
    name: 'Bridge the Gap',
    tagline: 'A cart waits on the left. The flag is on the right.',
    goal: 'Build a bridge over the chasm so the cart can roll to the flag. Push it with Grab, or pull it with a gravity well.',
    ground: [
      { x0: 0, x1: 560, y: FIELD.groundY },
      { x0: 720, x1: FIELD.width, y: FIELD.groundY },
    ],
    platforms: [],
    inventory: { box: 10, plank: 8, steel: 2, ball: 0, wheel: 0, balloon: 2, bomb: 0, well: 2 },
    par: 10,
    setup(engine) {
      const parts = [];
      const { parts: cartParts, body } = buildCart(engine, 380, FIELD.groundY);
      parts.push(...cartParts);
      // Two pins on the cliff edges to anchor a bridge to.
      const pinL = engine.addParticle(560, FIELD.groundY, { pin: true, r: 5, kind: 'pin' });
      const pinR = engine.addParticle(720, FIELD.groundY, { pin: true, r: 5, kind: 'pin' });
      parts.push({ id: -1, kind: 'pin', particles: [pinL], sticks: [] });
      parts.push({ id: -2, kind: 'pin', particles: [pinR], sticks: [] });
      return { parts, cart: body, flag: { x: 900, y: FIELD.groundY }, star: null, tower: null, crate: null };
    },
    checkWin(state) {
      if (!state.cart) return null;
      const c = partCentre(state.cart);
      if (!c) return null;
      if (c.x > 780 && c.y > FIELD.groundY - 120) return { stars: state.used <= this.par ? 3 : state.used <= this.par + 5 ? 2 : 1 };
      return null;
    },
  },
  {
    id: 'tower',
    name: 'Topple the Tower',
    tagline: 'Three bombs, six balls. One very smug tower.',
    goal: 'Knock the tower down: get 80% of its blocks onto the ground.',
    ground: FULL_GROUND,
    platforms: [],
    inventory: { box: 0, plank: 2, steel: 0, ball: 6, wheel: 0, balloon: 0, bomb: 3, well: 0 },
    par: 3,
    setup(engine) {
      const parts = buildTower(engine, 920, FIELD.groundY);
      return { parts, cart: null, flag: null, star: null, tower: parts, crate: null };
    },
    checkWin(state) {
      if (!state.tower) return null;
      let fallen = 0;
      let total = 0;
      for (const block of state.tower) {
        const c = partCentre(block);
        if (!c) continue;
        total += 1;
        if (c.y > FIELD.groundY - 64) fallen += 1;
      }
      if (total > 0 && fallen / total >= 0.8) {
        return { stars: state.used <= this.par ? 3 : state.used <= this.par + 3 ? 2 : 1 };
      }
      return null;
    },
  },
  {
    id: 'lift',
    name: 'Lift the Cargo',
    tagline: 'The star is high up. Balloons rise; wells pull.',
    goal: 'Get the steel crate to the star, any way you can.',
    ground: FULL_GROUND,
    platforms: [
      { x: 660, y: 470, w: 120 },
      { x: 1010, y: 330, w: 110 },
    ],
    inventory: { box: 2, plank: 4, steel: 0, ball: 0, wheel: 0, balloon: 6, bomb: 0, well: 2 },
    par: 5,
    setup(engine) {
      const parts = [];
      const crate = createBox(engine, 300, FIELD.groundY - 24, 48, 'steel');
      parts.push(crate);
      for (const pf of this.platforms) {
        const plat = createBox(engine, pf.x, pf.y, pf.w, 'steel');
        // Platforms are pinned: weld their corners to the sky.
        for (const p of plat.particles) {
          p.pin = true;
          p.im = 0;
        }
        parts.push(plat);
      }
      return { parts, cart: null, flag: null, star: { x: 990, y: 120 }, tower: null, crate };
    },
    checkWin(state) {
      if (!state.crate) return null;
      const c = partCentre(state.crate);
      if (!c) return null;
      if (Math.hypot(c.x - state.star.x, c.y - state.star.y) < 52) {
        return { stars: state.used <= this.par ? 3 : state.used <= this.par + 3 ? 2 : 1 };
      }
      return null;
    },
  },
];

/** A level's display name by id. */
export function levelById(id) {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}
