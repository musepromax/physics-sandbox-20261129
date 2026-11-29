// Gravity Forge's physics: verlet particles joined by distance sticks.
// A box is four particles with edge and diagonal sticks; a plank is two
// particles and one stick; a ball, wheel, balloon or bomb is one particle.
// Sticks break when stretched past their limit, so structures collapse the
// way they should. Gravity wells pull particles toward themselves, which is
// the game's one bent rule: gravity does not have to point down.
//
// Nothing here allocates during a step except visual effects, and no
// randomness enters the simulation except through the seeded `random`.
import { FIELD, GRAVITY, STEP } from './config.js';

/** Constraint iterations per step: more is stiffer, and stacks stay up. */
const ITERATIONS = 8;
/** Air drag on velocity each step (verlet damping). */
const DAMPING = 0.999;
/** A particle slower than this, squared, is asleep for dust purposes. */
const DUST_SPEED = 260;

export function createEngine(random) {
  const particles = [];
  const sticks = [];
  const wells = [];
  const effects = [];
  const state = {
    time: 0,
    wind: 0,
    gravity: GRAVITY,
    shake: 0,
    flash: 0,
    // Ground is a list of segments {x0, x1, y} so a level can cut a chasm.
    ground: [{ x0: 0, x1: FIELD.width, y: FIELD.groundY }],
  };
  let nextId = 1;

  /** A point mass. im is inverse mass (0 = pinned). r is collision radius. */
  function addParticle(x, y, options = {}) {
    const p = {
      id: nextId++,
      x, y, ox: x, oy: y,
      im: options.pin ? 0 : 1 / (options.mass ?? 1),
      r: options.r ?? 4,
      pin: !!options.pin,
      bouncy: options.bouncy ?? 0,
      friction: options.friction ?? 0.4,
      kind: options.kind ?? 'debris',
      part: options.part ?? null,
      dead: false,
      // Particles joined by a stick, so they never push each other apart.
      links: new Set(),
    };
    particles.push(p);
    return p;
  }

  /** A distance stick between two particles. breakAt is the stretch ratio
   *  (current / rest) at which it snaps; Infinity never breaks. */
  function addStick(a, b, options = {}) {
    const rest = options.rest ?? Math.hypot(a.x - b.x, a.y - b.y);
    const s = {
      a, b, rest,
      stiff: options.stiff ?? 1,
      breakAt: options.breakAt ?? Infinity,
      broken: false,
      solid: options.solid !== false,
    };
    sticks.push(s);
    a.links.add(b);
    b.links.add(a);
    return s;
  }

  function removeStick(s) {
    const i = sticks.indexOf(s);
    if (i >= 0) sticks.splice(i, 1);
    s.a.links.delete(s.b);
    s.b.links.delete(s.a);
  }

  function removeParticle(p) {
    p.dead = true;
    const i = particles.indexOf(p);
    if (i >= 0) particles.splice(i, 1);
    for (let j = sticks.length - 1; j >= 0; j -= 1) {
      if (sticks[j].a === p || sticks[j].b === p) sticks.splice(j, 1);
    }
  }

  function addWell(x, y, radius, strength) {
    const w = { x, y, radius, strength, spin: 0 };
    wells.push(w);
    return w;
  }

  function removeWell(w) {
    const i = wells.indexOf(w);
    if (i >= 0) wells.splice(i, 1);
  }

  function addEffect(effect) {
    effects.push(effect);
  }

  function burstDust(x, y, count, color) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const speed = 30 + random() * 140;
      effects.push({
        kind: 'dust', x, y,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 40,
        life: 0.5 + random() * 0.4, maxLife: 0.9, size: 2 + random() * 4, color,
      });
    }
  }

  function burstSparks(x, y, count, color) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const speed = 120 + random() * 420;
      effects.push({
        kind: 'spark', x, y,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        life: 0.4 + random() * 0.5, maxLife: 0.9, size: 1.5 + random() * 2, color,
      });
    }
  }

  /** A bomb going off: shove everything nearby, snap sticks in range, and
   *  make a mess. Returns the particles hit, so the caller can pop balloons. */
  function explode(x, y, radius = 170, power = 950) {
    state.flash = 0.12;
    state.shake = 9;
    burstSparks(x, y, 26, '#ffb454');
    burstSparks(x, y, 14, '#ff5d5d');
    burstDust(x, y, 10, '#8b93a3');
    effects.push({ kind: 'ring', x, y, life: 0.35, maxLife: 0.35, size: 8, color: '#ffd97a' });
    const hit = [];
    for (const p of particles) {
      if (p.pin) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius + p.r) continue;
      const f = (1 - d / (radius + p.r)) * power;
      const nx = d > 0.01 ? dx / d : 0;
      const ny = d > 0.01 ? dy / d : -1;
      // A verlet kick: shift the previous position, which becomes velocity.
      p.ox -= nx * f * STEP;
      p.oy -= ny * f * STEP;
      hit.push(p);
    }
    for (const s of sticks) {
      if (s.broken) continue;
      const mx = (s.a.x + s.b.x) / 2;
      const my = (s.a.y + s.b.y) / 2;
      if (Math.hypot(mx - x, my - y) < radius) {
        s.broken = true;
        removeStick(s);
      }
    }
    return hit;
  }

  /** A gust of wind, -1 (left) or 1 (right); it fades over a few seconds. */
  function gust(direction) {
    state.wind = direction * 1;
  }

  function particleAt(x, y, maxDist = 26) {
    let best = null;
    let bestD = maxDist;
    for (const p of particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD + p.r && d - p.r < bestD) {
        best = p;
        bestD = d - p.r;
      }
    }
    return best;
  }

  function particlesNear(x, y, radius) {
    const found = [];
    for (const p of particles) {
      if (Math.hypot(p.x - x, p.y - y) <= radius) found.push(p);
    }
    return found;
  }

  function groundYAt(x) {
    for (const g of state.ground) {
      if (x >= g.x0 && x <= g.x1) return g.y;
    }
    return Infinity;
  }

  function integrate(dt) {
    const dt2 = dt * dt;
    for (const p of particles) {
      if (p.pin) continue;
      const vx = (p.x - p.ox) * DAMPING;
      const vy = (p.y - p.oy) * DAMPING;
      p.ox = p.x;
      p.oy = p.y;
      let ax = state.wind * 260;
      let ay = state.gravity;
      if (p.kind === 'balloon') ay -= 2600; // a balloon rises
      for (const w of wells) {
        const dx = w.x - p.x;
        const dy = w.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 4 && d < w.radius) {
          const pull = w.strength * (1 - d / w.radius);
          ax += (dx / d) * pull;
          ay += (dy / d) * pull;
        }
      }
      p.x += vx + ax * dt2;
      p.y += vy + ay * dt2;
      // A balloon never rises faster than this: a steady lift, not a rocket.
      if (p.kind === 'balloon') {
        const maxRise = 150 * dt;
        if (p.oy - p.y > maxRise) p.y = p.oy - maxRise;
      }
    }
    state.wind *= 0.995;
  }

  function satisfySticks() {
    for (let iter = 0; iter < ITERATIONS; iter += 1) {
      for (const s of sticks) {
        if (s.broken) continue;
        const dx = s.b.x - s.a.x;
        const dy = s.b.y - s.a.y;
        const d = Math.hypot(dx, dy);
        if (d === 0) continue;
        const strain = d / s.rest;
        if (strain > s.breakAt) {
          s.broken = true;
          removeStick(s);
          continue;
        }
        const diff = ((d - s.rest) / d) * s.stiff;
        const w1 = s.a.im;
        const w2 = s.b.im;
        const sum = w1 + w2;
        if (sum === 0) continue;
        const f1 = (w1 / sum) * diff;
        const f2 = (w2 / sum) * diff;
        s.a.x += dx * f1;
        s.a.y += dy * f1;
        s.b.x -= dx * f2;
        s.b.y -= dy * f2;
      }
    }
  }

  function collideParticles() {
    for (let i = 0; i < particles.length; i += 1) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j += 1) {
        const b = particles[j];
        // Two particles a stick joins never push each other apart: the
        // stick already sets their distance (a cart's axle, a balloon's
        // string). Without this the axle breaks on the first frame.
        if (a.links.has(b)) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const overlap = (min - d) / 2;
        const w1 = a.im;
        const w2 = b.im;
        const sum = w1 + w2;
        if (sum === 0) continue;
        const push = overlap * 0.8;
        a.x -= nx * push * (w1 / sum) * 2;
        a.y -= ny * push * (w1 / sum) * 2;
        b.x += nx * push * (w2 / sum) * 2;
        b.y += ny * push * (w2 / sum) * 2;
        // Bounce: separate the previous positions a little along the normal.
        const rest = Math.max(a.bouncy, b.bouncy);
        if (rest > 0) {
          const rvx = (b.x - b.ox) - (a.x - a.ox);
          const rvy = (b.y - b.oy) - (a.y - a.oy);
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const jimp = (-vn * rest) / sum;
            a.ox += nx * jimp * w1;
            a.oy += ny * jimp * w1;
            b.ox -= nx * jimp * w2;
            b.oy -= ny * jimp * w2;
          }
        }
      }
    }
  }

  function collideSegments() {
    // A particle must not pass through a solid stick (a box edge, a plank).
    for (const s of sticks) {
      if (s.broken || !s.solid) continue;
      const ax = s.a.x;
      const ay = s.a.y;
      const bx = s.b.x;
      const by = s.b.y;
      const abx = bx - ax;
      const aby = by - ay;
      const len2 = abx * abx + aby * aby;
      if (len2 === 0) continue;
      for (const p of particles) {
        if (p.pin) continue;
        if (p === s.a || p === s.b) continue;
        // A particle joined to either end of this stick is part of the
        // same assembly (a wheel on its axle, a balloon on its string):
        // the stick must not push it away, or the assembly flies apart.
        if (p.links.has(s.a) || p.links.has(s.b)) continue;
        let t = ((p.x - ax) * abx + (p.y - ay) * aby) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = ax + abx * t;
        const cy = ay + aby * t;
        const dx = p.x - cx;
        const dy = p.y - cy;
        const d = Math.hypot(dx, dy);
        if (d >= p.r || d === 0) continue;
        const nx = dx / d;
        const ny = dy / d;
        const push = p.r - d;
        p.x += nx * push;
        p.y += ny * push;
      }
    }
  }

  function collideGround() {
    for (const p of particles) {
      if (p.pin) continue;
      const gy = groundYAt(p.x);
      if (gy === Infinity) continue;
      if (p.y + p.r > gy) {
        const impact = (p.y - p.oy) / STEP;
        p.y = gy - p.r;
        // Friction: bleed off horizontal velocity in proportion to the step.
        const vx = p.x - p.ox;
        p.ox = p.x - vx * (1 - p.friction * 4 * STEP);
        if (p.bouncy > 0 && impact > 60) {
          p.oy = p.y + (p.y - p.oy) * p.bouncy * 0.55;
        } else {
          p.oy = p.y;
        }
        if (impact > DUST_SPEED && random() < 0.5) {
          burstDust(p.x, gy, 2, '#8b93a3');
        }
      }
      if (p.x - p.r < 0) {
        p.x = p.r;
        p.ox = p.x;
      }
      if (p.x + p.r > FIELD.width) {
        p.x = FIELD.width - p.r;
        p.ox = p.x;
      }
      if (p.y > FIELD.height + 220 || p.x < -260 || p.x > FIELD.width + 260) {
        p.dead = true;
      }
    }
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      if (particles[i].dead) removeParticle(particles[i]);
    }
  }

  function stepEffects(dt) {
    for (let i = effects.length - 1; i >= 0; i -= 1) {
      const e = effects[i];
      e.life -= dt;
      if (e.life <= 0) {
        effects.splice(i, 1);
        continue;
      }
      if (e.kind === 'spark' || e.kind === 'dust') {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vy += (e.kind === 'spark' ? 500 : 160) * dt;
      }
    }
    for (const w of wells) w.spin += dt * 3;
    state.shake = Math.max(0, state.shake - dt * 30);
    state.flash = Math.max(0, state.flash - dt);
  }

  function step(dt = STEP) {
    state.time += dt;
    integrate(dt);
    satisfySticks();
    collideParticles();
    collideSegments();
    collideGround();
    collideBounds();
    stepEffects(dt);
  }

  /** The field's walls and ceiling: a part can fall out through the floor
   *  (into a chasm, where it is removed below), but never out the top or
   *  sides. Without this a balloon-lifted crate rises off the top of the
   *  world and never comes back. Clamping the previous position too, so
   *  the wall does not inject a spurious velocity that tears a part
   *  apart on the next step. */
  function collideBounds() {
    for (const p of particles) {
      if (p.pin) continue;
      if (p.x < p.r) { p.x = p.r; p.ox = p.x; }
      if (p.x > FIELD.width - p.r) { p.x = FIELD.width - p.r; p.ox = p.x; }
      if (p.y < p.r) { p.y = p.r; p.oy = p.y; }
    }
  }

  function clear() {
    particles.length = 0;
    sticks.length = 0;
    wells.length = 0;
    effects.length = 0;
    state.time = 0;
    state.wind = 0;
    state.shake = 0;
    state.flash = 0;
  }

  return {
    particles, sticks, wells, effects, state,
    addParticle, addStick, removeParticle, removeStick,
    addWell, removeWell, addEffect, burstDust, burstSparks,
    explode, gust, particleAt, particlesNear, groundYAt,
    step, clear,
  };
}
