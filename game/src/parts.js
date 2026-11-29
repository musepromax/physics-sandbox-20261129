// Gravity Forge's parts: every thing the player can place, built from the
// engine's particles and sticks. Placing near an existing particle welds to
// it, which is how structures hold together: a box whose corner lands on a
// plank's end shares that particle with it.
import { WELD_RADIUS } from './config.js';

let nextPartId = 1;

/** Find an existing particle close enough to weld to, or null. */
function weldTarget(engine, x, y, radius = WELD_RADIUS) {
  let best = null;
  let bestD = radius;
  for (const p of engine.particles) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

function corner(engine, x, y, part, radius = 5) {
  const target = weldTarget(engine, x, y);
  if (target) {
    target.part = target.part ?? part;
    return target;
  }
  return engine.addParticle(x, y, { r: radius, mass: 1, kind: 'joint', part });
}

/** A square box: four corner particles, four edge sticks, two diagonals.
 *  Wood breaks under strain; steel holds much longer. */
export function createBox(engine, cx, cy, size = 46, material = 'wood') {
  const part = { id: nextPartId++, kind: material === 'steel' ? 'steel' : 'box', particles: [], sticks: [] };
  const h = size / 2;
  const breakAt = material === 'steel' ? 1.7 : 1.28;
  const corners = [
    corner(engine, cx - h, cy - h, part),
    corner(engine, cx + h, cy - h, part),
    corner(engine, cx + h, cy + h, part),
    corner(engine, cx - h, cy + h, part),
  ];
  for (const c of corners) {
    if (!part.particles.includes(c)) part.particles.push(c);
    c.part = part;
  }
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
  for (let e = 0; e < edges.length; e += 1) {
    const [i, j] = edges[e];
    // The outline is the surface other parts rest on; the diagonals are
    // internal bracing and must not collide — a wheel hung under a box
    // overlaps a diagonal, and the segment push flings it (and the box)
    // apart on the first step.
    const solid = e < 4;
    part.sticks.push(engine.addStick(corners[i], corners[j], { stiff: 1, breakAt, solid }));
  }
  part.cx = cx;
  part.cy = cy;
  part.size = size;
  return part;
}

/** A plank from one dragged point to another: two particles, one stick. */
export function createPlank(engine, x0, y0, x1, y1, material = 'wood') {
  const part = { id: nextPartId++, kind: 'plank', particles: [], sticks: [] };
  // Plank ends are small (r=2): a wheel rolling over the joint between two
  // planks should feel the flat deck, not a 5 px bump from the end particle.
  const a = corner(engine, x0, y0, part, 2);
  const b = corner(engine, x1, y1, part, 2);
  part.particles.push(a, b);
  a.part = part;
  b.part = part;
  const breakAt = material === 'steel' ? 1.7 : 1.35;
  part.sticks.push(engine.addStick(a, b, { stiff: 1, breakAt, solid: true }));
  part.x0 = x0;
  part.y0 = y0;
  part.x1 = x1;
  part.y1 = y1;
  return part;
}

/** A single-particle part: ball, wheel, balloon or bomb. */
export function createSingle(engine, kind, x, y, options = {}) {
  const part = { id: nextPartId++, kind, particles: [], sticks: [] };
  const p = engine.addParticle(x, y, {
    r: options.r ?? 16,
    mass: options.mass ?? 1,
    bouncy: options.bouncy ?? 0,
    friction: options.friction ?? 0.4,
    kind,
    part,
  });
  part.particles.push(p);
  part.p = p;
  if (kind === 'balloon') {
    // A balloon's string is drawn, not simulated; the lift is in the engine.
    part.popped = false;
  }
  if (kind === 'bomb') {
    part.fuse = null; // seconds left once lit; null means unlit
  }
  if (kind === 'wheel') {
    part.spin = 0;
  }
  return part;
}

export function createBall(engine, x, y) {
  return createSingle(engine, 'ball', x, y, { r: 17, mass: 1.2, bouncy: 0.55, friction: 0.25 });
}

export function createWheel(engine, x, y) {
  return createSingle(engine, 'wheel', x, y, { r: 24, mass: 2.5, bouncy: 0.15, friction: 0.05 });
}

export function createBalloon(engine, x, y) {
  const part = createSingle(engine, 'balloon', x, y, { r: 20, mass: 2, bouncy: 0.1, friction: 0.1 });
  // A balloon ties itself to whatever it was placed on: the string is a
  // stick to the nearest particle, so it can lift a crate instead of
  // floating away alone. The reach is generous (32 px) so a balloon set
  // down above the middle of a crate still finds its corner.
  const target = weldTarget(engine, x, y + 24, 32);
  if (target && target !== part.p) {
    part.attach = target;
    part.sticks.push(engine.addStick(part.p, target, { stiff: 0.9, breakAt: 1.5, solid: false }));
  }
  return part;
}

export function createBomb(engine, x, y) {
  return createSingle(engine, 'bomb', x, y, { r: 14, mass: 1.4, bouncy: 0.2, friction: 0.5 });
}

/** A gravity well: a static anchor that pulls everything nearby toward it.
 *  This is the game's bent rule. It is a part like any other, so the eraser
 *  can remove it and the inventory can limit it. */
export function createWell(engine, x, y) {
  const part = { id: nextPartId++, kind: 'well', particles: [], sticks: [] };
  const anchor = engine.addParticle(x, y, { pin: true, r: 10, kind: 'well', part });
  part.particles.push(anchor);
  part.p = anchor;
  part.well = engine.addWell(x, y, 260, 2400);
  return part;
}

/** A pin: a static point to weld structures to. */
export function createPin(engine, x, y) {
  const part = { id: nextPartId++, kind: 'pin', particles: [], sticks: [] };
  const p = engine.addParticle(x, y, { pin: true, r: 5, kind: 'pin', part });
  part.particles.push(p);
  part.p = p;
  return part;
}

/** Remove a whole part: its sticks, its well, and particles nothing else
 *  shares. Shared (welded) particles stay, so neighbours keep standing. */
export function removePart(engine, part) {
  if (part.well) engine.removeWell(part.well);
  for (const s of [...part.sticks]) engine.removeStick(s);
  for (const p of [...part.particles]) {
    const shared = engine.sticks.some((s) => s.a === p || s.b === p);
    if (!shared) engine.removeParticle(p);
    else if (p.part === part) p.part = null;
  }
  part.particles.length = 0;
  part.sticks.length = 0;
}

/** The part under a point, if any: nearest particle within its radius plus
 *  a little slack, preferring single-particle parts. */
export function partAt(engine, parts, x, y) {
  let best = null;
  let bestD = 30;
  for (const part of parts) {
    for (const p of part.particles) {
      const d = Math.hypot(p.x - x, p.y - y) - p.r;
      if (d < bestD) {
        best = part;
        bestD = d;
      }
    }
  }
  return best;
}

/** A part's centre, for goals and the HUD. */
export function partCentre(part) {
  if (part.particles.length === 0) return null;
  let x = 0;
  let y = 0;
  for (const p of part.particles) {
    x += p.x;
    y += p.y;
  }
  return { x: x / part.particles.length, y: y / part.particles.length };
}
