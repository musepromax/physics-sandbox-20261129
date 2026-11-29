// Gravity Forge's renderer: everything the player sees, painted on one
// canvas. The field is a fixed 1280x720 area scaled to the window, so a
// screenshot at 1280x720 is exactly the field. Parts are drawn from their
// particles, so a collapsing structure looks collapsed: the drawing never
// pretends a broken box is whole.
import { FIELD, FONT, PALETTE, TOOLS, TOOLBAR } from './config.js';
import { partCentre } from './parts.js';

const TAU = Math.PI * 2;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBoxPart(ctx, part) {
  const ps = part.particles;
  if (ps.length < 4) return;
  const [a, b, c, d] = ps;
  const steel = part.kind === 'steel';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(d.x, d.y);
  ctx.closePath();
  ctx.fillStyle = steel ? PALETTE.steel : PALETTE.wood;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = steel ? PALETTE.steelEdge : PALETTE.woodEdge;
  ctx.stroke();
  // Grain for wood, rivets for steel, drawn from the corners so they follow
  // the part as it tumbles.
  const mx = (a.x + b.x + c.x + d.x) / 4;
  const my = (a.y + b.y + c.y + d.y) / 4;
  if (steel) {
    ctx.fillStyle = PALETTE.steelDark;
    for (const p of ps) {
      ctx.beginPath();
      ctx.arc((p.x + mx) / 2, (p.y + my) / 2, 2.5, 0, TAU);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo((a.x + d.x) / 2, (a.y + d.y) / 2);
    ctx.lineTo((b.x + c.x) / 2, (b.y + c.y) / 2);
    ctx.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
    ctx.lineTo((d.x + c.x) / 2, (d.y + c.y) / 2);
    ctx.stroke();
  }
}

function drawPlank(ctx, part) {
  const [a, b] = part.particles;
  if (!a || !b) return;
  ctx.strokeStyle = PALETTE.woodEdge;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.wood;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.fillStyle = PALETTE.woodDark;
  for (const p of [a, b]) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.5, 0, TAU);
    ctx.fill();
  }
}

function drawBall(ctx, part) {
  const p = part.p;
  if (!p) return;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, TAU);
  ctx.fillStyle = PALETTE.ball;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#a32e28';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.28, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fill();
}

function drawWheel(ctx, part) {
  const p = part.p;
  if (!p) return;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, TAU);
  ctx.fillStyle = PALETTE.wheel;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#101216';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r * 0.45, 0, TAU);
  ctx.fillStyle = PALETTE.wheelHub;
  ctx.fill();
  ctx.strokeStyle = PALETTE.wheelHub;
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i += 1) {
    const a = (part.spin ?? 0) + (i * TAU) / 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(a) * p.r * 0.85, p.y + Math.sin(a) * p.r * 0.85);
    ctx.stroke();
  }
}

function drawBalloon(ctx, part) {
  const p = part.p;
  if (!p || part.popped) return;
  // The string: to whatever the balloon is tied to, or hanging below it.
  const ax = part.attach ? part.attach.x : p.x + Math.sin((p.x + p.y) * 0.02) * 6;
  const ay = part.attach ? part.attach.y : p.y + p.r * 2.2;
  ctx.strokeStyle = '#d8dce6';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y + p.r * 0.8);
  ctx.quadraticCurveTo((p.x + ax) / 2, (p.y + ay) / 2 + 6, ax, ay);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, TAU);
  ctx.fillStyle = PALETTE.balloon;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#c22e5f';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.3, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fill();
}

function drawBomb(ctx, part, time) {
  const p = part.p;
  if (!p) return;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, TAU);
  ctx.fillStyle = PALETTE.bomb;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#000';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.25, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fill();
  // The fuse: a short line with a spark when the bomb is lit.
  const fx = p.x + p.r * 0.5;
  const fy = p.y - p.r * 0.75;
  ctx.strokeStyle = '#c9a35f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x + p.r * 0.2, p.y - p.r * 0.6);
  ctx.lineTo(fx, fy);
  ctx.stroke();
  if (part.fuse !== null) {
    const flicker = 3 + Math.sin(time * 40) * 1.5;
    ctx.beginPath();
    ctx.arc(fx, fy, flicker, 0, TAU);
    ctx.fillStyle = '#ffd94d';
    ctx.fill();
  }
}

function drawWell(ctx, part, time) {
  const p = part.p;
  if (!p) return;
  const w = part.well;
  const radius = w ? w.radius : 230;
  // A thin dashed ring shows how far the well reaches; the swirl is the well.
  ctx.save();
  ctx.strokeStyle = 'rgba(167,139,250,0.4)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, TAU);
  ctx.stroke();
  ctx.restore();
  for (let ring = 0; ring < 3; ring += 1) {
    const rr = 14 + ring * 9;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rr, time * (2 + ring) + ring, time * (2 + ring) + ring + Math.PI * 1.3);
    ctx.strokeStyle = ring === 0 ? PALETTE.wellCore : PALETTE.well;
    ctx.lineWidth = ring === 0 ? 3 : 2;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(p.x, p.y, 5, 0, TAU);
  ctx.fillStyle = PALETTE.wellCore;
  ctx.fill();
}

function drawPin(ctx, part) {
  const p = part.p;
  if (!p) return;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 6, 0, TAU);
  ctx.fillStyle = '#c8ccd4';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#5d6f88';
  ctx.stroke();
}

function drawEffects(ctx, effects) {
  for (const e of effects) {
    const alpha = Math.max(0, e.life / e.maxLife);
    if (e.kind === 'dust') {
      ctx.globalAlpha = alpha * 0.6;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size * (1.6 - alpha * 0.6), 0, TAU);
      ctx.fillStyle = e.color;
      ctx.fill();
    } else if (e.kind === 'spark') {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = e.color;
      ctx.lineWidth = e.size;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x - e.vx * 0.03, e.y - e.vy * 0.03);
      ctx.stroke();
    } else if (e.kind === 'ring') {
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size + (1 - alpha) * 90, 0, TAU);
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawBackground(ctx, world, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(1, PALETTE.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Sun, low on the right so it never sits behind the level name or the
  // parts-used line at the top.
  ctx.beginPath();
  ctx.arc(1120, 200, 34, 0, TAU);
  ctx.fillStyle = PALETTE.sun;
  ctx.fill();
  ctx.fillStyle = PALETTE.cloud;
  ctx.globalAlpha = 0.16;
  for (let i = 0; i < 3; i += 1) {
    const cx = ((time * 6 + i * 430) % 1500) - 120;
    const cy = 70 + i * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70, 16, 0, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Hills.
  ctx.fillStyle = PALETTE.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, FIELD.groundY);
  ctx.quadraticCurveTo(320, 520, 640, FIELD.groundY);
  ctx.quadraticCurveTo(960, 560, 1280, FIELD.groundY);
  ctx.lineTo(1280, FIELD.height);
  ctx.lineTo(0, FIELD.height);
  ctx.closePath();
  ctx.fill();
  // Ground segments (a level may cut a chasm).
  for (const g of world.level.ground) {
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(g.x0, g.y, g.x1 - g.x0, FIELD.height - g.y);
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(g.x0, g.y, g.x1 - g.x0, 10);
    ctx.fillStyle = PALETTE.groundDark;
    for (let x = g.x0 + 14; x < g.x1 - 10; x += 46) {
      ctx.fillRect(x, g.y + 22, 18, 5);
      ctx.fillRect(x + 24, g.y + 40, 12, 4);
    }
  }
}

function drawFlag(ctx, flag, time) {
  if (!flag) return;
  const wave = Math.sin(time * 5) * 4;
  ctx.strokeStyle = '#d8dce6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(flag.x, flag.y);
  ctx.lineTo(flag.x, flag.y - 64);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(flag.x, flag.y - 64);
  ctx.quadraticCurveTo(flag.x + 22, flag.y - 60 + wave, flag.x + 40, flag.y - 54 + wave);
  ctx.lineTo(flag.x, flag.y - 42);
  ctx.closePath();
  ctx.fillStyle = PALETTE.flag;
  ctx.fill();
}

function drawStar(ctx, star, time) {
  if (!star) return;
  const pulse = 1 + Math.sin(time * 3) * 0.08;
  ctx.save();
  ctx.translate(star.x, star.y);
  ctx.scale(pulse, pulse);
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? 22 : 9;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = PALETTE.star;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#b8912a';
  ctx.stroke();
  ctx.restore();
}

function toolIcon(ctx, id, x, y, size) {
  const s = size;
  ctx.save();
  ctx.translate(x, y);
  if (id === 'box' || id === 'steel') {
    ctx.fillStyle = id === 'steel' ? PALETTE.steel : PALETTE.wood;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeStyle = id === 'steel' ? PALETTE.steelEdge : PALETTE.woodEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(-s / 2, -s / 2, s, s);
  } else if (id === 'plank') {
    ctx.strokeStyle = PALETTE.wood;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s / 2, s / 3);
    ctx.lineTo(s / 2, -s / 3);
    ctx.stroke();
  } else if (id === 'ball') {
    ctx.beginPath();
    ctx.arc(0, 0, s / 2.4, 0, TAU);
    ctx.fillStyle = PALETTE.ball;
    ctx.fill();
  } else if (id === 'wheel') {
    ctx.beginPath();
    ctx.arc(0, 0, s / 2.4, 0, TAU);
    ctx.fillStyle = PALETTE.wheel;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, s / 5, 0, TAU);
    ctx.fillStyle = PALETTE.wheelHub;
    ctx.fill();
  } else if (id === 'balloon') {
    ctx.beginPath();
    ctx.arc(0, -s / 6, s / 3, 0, TAU);
    ctx.fillStyle = PALETTE.balloon;
    ctx.fill();
    ctx.strokeStyle = '#d8dce6';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, s / 6);
    ctx.lineTo(0, s / 2);
    ctx.stroke();
  } else if (id === 'bomb') {
    ctx.beginPath();
    ctx.arc(0, 0, s / 2.6, 0, TAU);
    ctx.fillStyle = PALETTE.bomb;
    ctx.fill();
    ctx.strokeStyle = '#c9a35f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -s / 2.6);
    ctx.lineTo(s / 4, -s / 2);
    ctx.stroke();
  } else if (id === 'well') {
    for (let ring = 0; ring < 3; ring += 1) {
      ctx.beginPath();
      ctx.arc(0, 0, 5 + ring * 5, ring, ring + Math.PI * 1.3);
      ctx.strokeStyle = PALETTE.well;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  } else if (id === 'grab') {
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, s / 3, 0.6, TAU - 0.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s / 3, -s / 3);
    ctx.lineTo(s / 2, -s / 2);
    ctx.stroke();
  } else if (id === 'erase') {
    ctx.strokeStyle = PALETTE.danger;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s / 3, -s / 3);
    ctx.lineTo(s / 3, s / 3);
    ctx.moveTo(s / 3, -s / 3);
    ctx.lineTo(-s / 3, s / 3);
    ctx.stroke();
  }
  ctx.restore();
}

function drawToolbar(ctx, world) {
  ctx.fillStyle = 'rgba(16, 20, 32, 0.82)';
  roundRect(ctx, TOOLBAR.x - 6, TOOLBAR.y - 6, TOOLS.length * (TOOLBAR.button + TOOLBAR.gap) + 6, TOOLBAR.height + 12, 10);
  ctx.fill();
  TOOLS.forEach((tool, i) => {
    const bx = TOOLBAR.x + i * (TOOLBAR.button + TOOLBAR.gap);
    const by = TOOLBAR.y;
    const selected = world.tool === tool.id;
    ctx.fillStyle = selected ? 'rgba(255,180,84,0.28)' : PALETTE.panel;
    roundRect(ctx, bx, by, TOOLBAR.button, TOOLBAR.button, 8);
    ctx.fill();
    ctx.lineWidth = selected ? 2.5 : 1.5;
    ctx.strokeStyle = selected ? PALETTE.accent : PALETTE.panelEdge;
    ctx.stroke();
    toolIcon(ctx, tool.id, bx + TOOLBAR.button / 2, by + TOOLBAR.button / 2 - 4, 26);
    ctx.fillStyle = selected ? PALETTE.accent : PALETTE.muted;
    ctx.font = `600 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(tool.key, bx + TOOLBAR.button / 2, by + TOOLBAR.button - 5);
    // Inventory left, when the level limits it.
    if (world.inventory && world.inventory[tool.id] !== undefined && world.inventory[tool.id] !== null) {
      const left = world.inventory[tool.id];
      ctx.fillStyle = left === 0 ? PALETTE.danger : PALETTE.text;
      ctx.font = `700 12px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(String(left), bx + TOOLBAR.button - 4, by + 13);
    }
  });
  // The selected tool's name already shows in the hint line at the bottom,
  // so nothing is drawn beside the buttons: the level name and goal live
  // in the top-right corner and must not collide with it.
}

/** Split a string into lines that fit maxW, on word boundaries. */
function wrapText(ctx, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxW && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawHud(ctx, world) {
  // Level name and goal, top right, wrapped so they never reach the toolbar.
  // (The selected tool's name already shows in the hint line at the bottom.)
  const right = FIELD.width - 16;
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText(world.level.name, right, 30);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `13px ${FONT}`;
  const lines = wrapText(ctx, world.level.goal, 520).slice(0, 3);
  lines.forEach((line, i) => {
    ctx.fillText(line, right, 52 + i * 19);
  });
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `13px ${FONT}`;
  const partsY = 52 + lines.length * 19 + 4;
  ctx.fillText(`Parts used: ${world.used}   Time: ${Math.floor(world.elapsed)}s`, right, partsY);
  if (world.engine.state.wind !== 0) {
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText(world.engine.state.wind > 0 ? 'Wind →' : '← Wind', FIELD.width - 16, partsY + 20);
  }
  if (world.toast) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(16, 20, 32, 0.85)';
    const w = ctx.measureText(world.toast).width + 28;
    roundRect(ctx, FIELD.width / 2 - w / 2, 92, w, 30, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `14px ${FONT}`;
    ctx.fillText(world.toast, FIELD.width / 2, 112);
  }
}

function drawGhost(ctx, world) {
  if (world.showGhost === false) return;
  const m = world.mouse;
  if (m.y < TOOLBAR.y + TOOLBAR.height + 8) return;
  if (world.tool === 'plank' && world.dragStart) {
    ctx.strokeStyle = 'rgba(255,180,84,0.85)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(world.dragStart.x, world.dragStart.y);
    ctx.lineTo(m.x, m.y);
    ctx.stroke();
    return;
  }
  if (world.tool === 'grab' || world.tool === 'erase') return;
  ctx.globalAlpha = 0.45;
  if (world.tool === 'box' || world.tool === 'steel') {
    ctx.fillStyle = world.tool === 'steel' ? PALETTE.steel : PALETTE.wood;
    ctx.fillRect(m.x - 23, m.y - 23, 46, 46);
  } else if (world.tool === 'ball') {
    ctx.beginPath();
    ctx.arc(m.x, m.y, 17, 0, TAU);
    ctx.fillStyle = PALETTE.ball;
    ctx.fill();
  } else if (world.tool === 'wheel') {
    ctx.beginPath();
    ctx.arc(m.x, m.y, 24, 0, TAU);
    ctx.fillStyle = PALETTE.wheel;
    ctx.fill();
  } else if (world.tool === 'balloon') {
    ctx.beginPath();
    ctx.arc(m.x, m.y, 20, 0, TAU);
    ctx.fillStyle = PALETTE.balloon;
    ctx.fill();
  } else if (world.tool === 'bomb') {
    ctx.beginPath();
    ctx.arc(m.x, m.y, 14, 0, TAU);
    ctx.fillStyle = PALETTE.bomb;
    ctx.fill();
  } else if (world.tool === 'well') {
    ctx.beginPath();
    ctx.arc(m.x, m.y, 14, 0, TAU);
    ctx.strokeStyle = PALETTE.well;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 0.12;
    ctx.beginPath();
    ctx.arc(m.x, m.y, 110, 0, TAU);
    ctx.fillStyle = PALETTE.well;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawParts(ctx, world, time) {
  for (const part of world.parts) {
    if (part.kind === 'box' || part.kind === 'steel') drawBoxPart(ctx, part);
    else if (part.kind === 'plank') drawPlank(ctx, part);
    else if (part.kind === 'ball') drawBall(ctx, part);
    else if (part.kind === 'wheel') drawWheel(ctx, part);
    else if (part.kind === 'balloon') drawBalloon(ctx, part);
    else if (part.kind === 'bomb') drawBomb(ctx, part, time);
    else if (part.kind === 'well') drawWell(ctx, part, time);
    else if (part.kind === 'pin') drawPin(ctx, part);
  }
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(10, 14, 26, 0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `800 64px ${FONT}`;
  ctx.fillText('GRAVITY FORGE', FIELD.width / 2, 150);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `20px ${FONT}`;
  ctx.fillText('Build. Break. Bend gravity.', FIELD.width / 2, 188);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `15px ${FONT}`;
  ctx.fillText('A physics sandbox: stack it, bridge it, blow it up — and drop a gravity well anywhere.', FIELD.width / 2, 216);
  // Level list: Free Play plus the three challenges, with earned stars.
  const items = [
    { id: 'free', name: 'Free Play', desc: 'No goal — just build' },
    { id: 'bridge', name: 'Bridge the Gap', desc: 'Get the cart to the flag' },
    { id: 'tower', name: 'Topple the Tower', desc: 'Knock 80% of it down' },
    { id: 'lift', name: 'Lift the Cargo', desc: 'Raise the crate to the star' },
  ];
  const rowH = 56;
  const top = 258;
  items.forEach((item, i) => {
    const y = top + i * rowH;
    const selected = world.menuIndex === i;
    if (selected) {
      ctx.fillStyle = 'rgba(255,180,84,0.16)';
      roundRect(ctx, FIELD.width / 2 - 260, y - 28, 520, 50, 10);
      ctx.fill();
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = selected ? PALETTE.text : PALETTE.muted;
    ctx.font = `700 19px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(item.name, FIELD.width / 2 - 240, y);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `14px ${FONT}`;
    ctx.fillText(item.desc, FIELD.width / 2 - 240, y + 20);
    const stars = world.best[item.id] ?? 0;
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.star;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('★'.repeat(stars) + '☆'.repeat(3 - stars), FIELD.width / 2 + 240, y + 4);
  });
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `14px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('↑ ↓ choose · Space start · H help · 1–0 tools · drag to build', FIELD.width / 2, top + items.length * rowH + 34);
}

function drawOverlay(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(10, 14, 26, 0.66)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = accent ?? PALETTE.text;
  ctx.font = `800 44px ${FONT}`;
  ctx.fillText(title, FIELD.width / 2, 300);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `17px ${FONT}`;
  lines.forEach((line, i) => {
    ctx.fillText(line, FIELD.width / 2, 344 + i * 30);
  });
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function draw(world) {
    const time = world.elapsed;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvas.clientWidth * dpr;
    const ch = canvas.clientHeight * dpr;
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const scale = Math.min(cw / FIELD.width, ch / FIELD.height);
    const ox = (cw - FIELD.width * scale) / 2;
    const oy = (ch - FIELD.height * scale) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0e1424';
    ctx.fillRect(0, 0, cw, ch);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    if (world.engine.state.shake > 0.2) {
      const s = world.engine.state.shake;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    drawBackground(ctx, world, time);
    drawFlag(ctx, world.levelState.flag, time);
    drawStar(ctx, world.levelState.star, time);
    drawParts(ctx, world, time);
    drawEffects(ctx, world.engine.effects);
    if (world.mode === 'play' || world.mode === 'paused' || world.mode === 'won') {
      drawToolbar(ctx, world);
      drawHud(ctx, world);
      if (world.mode === 'play') drawGhost(ctx, world);
    }
    if (world.engine.state.flash > 0) {
      ctx.fillStyle = `rgba(255, 240, 200, ${world.engine.state.flash * 2.2})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (world.mode === 'title') drawTitle(ctx, world);
    else if (world.mode === 'paused') {
      drawOverlay(ctx, 'Paused', ['Space — resume', 'R — restart level', 'Esc — back to menu']);
    } else if (world.mode === 'won') {
      drawOverlay(ctx, 'Level Complete!', [
        `★`.repeat(world.wonStars) + `☆`.repeat(3 - world.wonStars),
        'Space — next level   ·   R — replay   ·   Esc — menu',
      ], PALETTE.star);
    } else if (world.mode === 'help') {
      drawOverlay(ctx, 'How to play', [
        '1–0 — pick a tool · Click — place · Drag — lay a plank or grab a part',
        'Space — pause · R — restart · C — clear · W — wind gust · M — mute',
        'Weld: place a part so its corner touches another part.',
        'Gravity wells pull everything nearby — gravity does not have to point down.',
        'Esc — back',
      ]);
    }
  }

  return { draw };
}
