// Rendering: the whole circuit is painted once into an offscreen canvas
// (grass, lake, asphalt ribbon, curbs, start line, trees, grandstand), then
// each frame blits the camera's slice of it and draws the living parts —
// karts, item boxes, rockets, oil, particles and the HUD — on top.

import { CENTERLINE, LAP_LENGTH, SHORTCUT, TRACK_WIDTH, WORLD, boostPadPositions } from './track.js';
import { ITEM_DEFS } from './items.js';

const WORLD_SCALE = 0.5;
let worldCanvas = null;
const pads = boostPadPositions();

function seededRandom(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function ribbon(ctx, width, style) {
  const { samples } = CENTERLINE;
  ctx.beginPath();
  for (let i = 0; i <= samples.length; i++) {
    const p = samples[i % samples.length];
    const x = p.x + p.nx * width / 2, y = p.y + p.ny * width / 2;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = samples.length; i >= 0; i--) {
    const p = samples[i % samples.length];
    ctx.lineTo(p.x - p.nx * width / 2, p.y - p.ny * width / 2);
  }
  ctx.closePath();
  ctx.fillStyle = style;
  ctx.fill();
}

function paintWorld() {
  const c = document.createElement('canvas');
  c.width = WORLD.w * WORLD_SCALE;
  c.height = WORLD.h * WORLD_SCALE;
  const ctx = c.getContext('2d');
  ctx.scale(WORLD_SCALE, WORLD_SCALE);
  const rand = seededRandom(20261223);

  // Sunset meadow base with mowing stripes and speckle.
  const grad = ctx.createLinearGradient(0, 0, WORLD.w, WORLD.h);
  grad.addColorStop(0, '#7fae4c');
  grad.addColorStop(0.55, '#679c3e');
  grad.addColorStop(1, '#548a34');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let x = 0; x < WORLD.w; x += 360) ctx.fillRect(x, 0, 180, WORLD.h);
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,240,170,0.10)' : 'rgba(30,70,20,0.12)';
    ctx.fillRect(rand() * WORLD.w, rand() * WORLD.h, 7, 3);
  }

  // A lake inside the big northern loop, with a sandy rim.
  ctx.beginPath();
  ctx.ellipse(2580, 760, 430, 190, -0.12, 0, Math.PI * 2);
  ctx.fillStyle = '#e8d29a';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(2580, 760, 398, 162, -0.12, 0, Math.PI * 2);
  const lake = ctx.createLinearGradient(2200, 600, 3000, 920);
  lake.addColorStop(0, '#5ec8e6');
  lake.addColorStop(1, '#2b7fb8');
  ctx.fillStyle = lake;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    const y = 660 + i * 34;
    ctx.moveTo(2320 + rand() * 120, y);
    ctx.quadraticCurveTo(2580, y - 16, 2840 - rand() * 120, y);
    ctx.stroke();
  }

  // Dirt shortcut first (under the asphalt joins), then the ribbon stack:
  // pale apron, red-white curbs, asphalt, centre dashes.
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(SHORTCUT.ax, SHORTCUT.ay);
  ctx.lineTo(SHORTCUT.bx, SHORTCUT.by);
  ctx.strokeStyle = '#c9a35f';
  ctx.lineWidth = SHORTCUT.width;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,84,40,0.35)';
  ctx.lineWidth = SHORTCUT.width * 0.55;
  ctx.stroke();

  ribbon(ctx, TRACK_WIDTH + 64, '#d8cfb8');
  // Curbs: alternating segments along both edges.
  const { samples } = CENTERLINE;
  for (let i = 0; i < samples.length; i += 4) {
    const p = samples[i], q = samples[(i + 4) % samples.length];
    ctx.fillStyle = (i / 4) % 2 === 0 ? '#e2492f' : '#f6f1e7';
    for (const side of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(p.x + p.nx * side * TRACK_WIDTH / 2, p.y + p.ny * side * TRACK_WIDTH / 2);
      ctx.lineTo(q.x + q.nx * side * TRACK_WIDTH / 2, q.y + q.ny * side * TRACK_WIDTH / 2);
      ctx.lineTo(q.x + q.nx * side * (TRACK_WIDTH / 2 + 30), q.y + q.ny * side * (TRACK_WIDTH / 2 + 30));
      ctx.lineTo(p.x + p.nx * side * (TRACK_WIDTH / 2 + 30), p.y + p.ny * side * (TRACK_WIDTH / 2 + 30));
      ctx.closePath();
      ctx.fill();
    }
  }
  const asphalt = ctx.createLinearGradient(0, 0, WORLD.w, WORLD.h);
  asphalt.addColorStop(0, '#4a4f5e');
  asphalt.addColorStop(1, '#3a3f4d');
  ribbon(ctx, TRACK_WIDTH, asphalt);
  // Edge lines and centre dashes.
  for (const side of [1, -1]) {
    ctx.beginPath();
    for (let i = 0; i <= samples.length; i++) {
      const p = samples[i % samples.length];
      const x = p.x + p.nx * side * (TRACK_WIDTH / 2 - 12);
      const y = p.y + p.ny * side * (TRACK_WIDTH / 2 - 12);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,214,90,0.8)';
  for (let i = 0; i < samples.length; i += 9) {
    const p = samples[i];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    ctx.fillRect(-26, -4, 52, 8);
    ctx.restore();
  }

  // Checkered start/finish band across the line at s = 0.
  const start = samples[0];
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(Math.atan2(start.ty, start.tx));
  const cell = TRACK_WIDTH / 10;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 10; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#16181f' : '#f6f1e7';
      ctx.fillRect(-row * cell * 0.72, -TRACK_WIDTH / 2 + col * cell, cell * 0.72, cell);
    }
  }
  ctx.restore();

  // Grandstand + pit tents beside the start straight.
  paintGrandstand(ctx, 2050, 3060);
  paintTent(ctx, 1500, 3120, '#ff6fa5');
  paintTent(ctx, 1720, 3140, '#3fa7ff');
  paintTent(ctx, 2650, 3080, '#ffb03a');
  paintBillboard(ctx, 3450, 2350, -0.5, 'SUNSET GP', '#e2492f');
  paintBillboard(ctx, 1050, 1330, 0.9, 'DRIFT!', '#14509e');
  paintBillboard(ctx, 2900, 1180, 0.15, 'BOOST →', '#2e7d32');

  // Trees scattered away from the asphalt.
  let planted = 0, guard = 0;
  while (planted < 150 && guard++ < 4000) {
    const x = 120 + rand() * (WORLD.w - 240);
    const y = 120 + rand() * (WORLD.h - 240);
    let clear = true;
    for (let i = 0; i < samples.length; i += 8) {
      const p = samples[i];
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < 300 * 300) { clear = false; break; }
    }
    if (!clear) continue;
    if ((x - 2580) ** 2 / (470 ** 2) + (y - 760) ** 2 / (230 ** 2) < 1) continue;
    paintTree(ctx, x, y, 30 + rand() * 34, rand);
    planted++;
  }
  return c;
}

function paintTree(ctx, x, y, r, rand) {
  ctx.beginPath();
  ctx.ellipse(x + r * 0.35, y + r * 0.4, r * 0.95, r * 0.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(25,55,18,0.35)';
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = rand() * Math.PI * 2, d = rand() * r * 0.45;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.55 + rand() * 0.3), 0, Math.PI * 2);
    ctx.fillStyle = ['#3e7d2c', '#4c9136', '#5da244', '#35702a'][i % 4];
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x - r * 0.25, y - r * 0.3, r * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(190,235,150,0.55)';
  ctx.fill();
}

function paintGrandstand(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(25,35,55,0.3)';
  ctx.fillRect(-330, -38, 680, 190);
  for (let row = 0; row < 5; row++) {
    ctx.fillStyle = ['#dfe6f2', '#c9d4e8', '#dfe6f2', '#c9d4e8', '#dfe6f2'][row];
    ctx.fillRect(-340, -70 + row * 34, 680, 30);
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = ['#e2492f', '#3fa7ff', '#ffcf3f', '#ff6fa5', '#7ed957'][(i + row * 7) % 5];
      ctx.beginPath();
      ctx.arc(-322 + i * 14.4, -55 + row * 34, 5.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#e2492f';
  ctx.fillRect(-356, -104, 712, 30);
  ctx.fillStyle = '#fff7e8';
  ctx.font = '900 24px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SUNSET KART GP', 0, -81);
  ctx.restore();
}

function paintTent(ctx, x, y, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(25,35,55,0.28)';
  ctx.fillRect(-86, -52, 182, 122);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-95, 55); ctx.lineTo(0, -70); ctx.lineTo(95, 55); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.moveTo(-32, 55); ctx.lineTo(0, -70); ctx.lineTo(32, 55); ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function paintBillboard(ctx, x, y, rot, text, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = '#5a4632';
  ctx.fillRect(-8, 26, 16, 70);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-150, -52, 300, 84, 14);
  ctx.fill();
  ctx.strokeStyle = '#fff7e8';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#fff7e8';
  ctx.font = '900 42px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, -8);
  ctx.restore();
}

export function worldImage() {
  if (!worldCanvas) worldCanvas = paintWorld();
  return worldCanvas;
}

// ---- particles -------------------------------------------------------------
export function makeParticles() { return []; }

export function spawnParticles(list, x, y, kind, n = 10) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = kind === 'burst' ? 90 + Math.random() * 260 : 30 + Math.random() * 90;
    list.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.45 + Math.random() * 0.55, maxLife: 1, kind,
      size: kind === 'smoke' ? 13 + Math.random() * 15 : 4 + Math.random() * 7,
      hue: Math.random() * 360,
    });
  }
}

export function stepParticles(list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) { list.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= Math.exp(-2.2 * dt); p.vy *= Math.exp(-2.2 * dt);
    if (p.kind === 'smoke') p.size += dt * 26;
  }
}

function drawParticles(ctx, list) {
  for (const p of list) {
    const a = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'smoke') ctx.fillStyle = `rgba(235,238,245,${a * 0.4})`;
    else if (p.kind === 'spark') ctx.fillStyle = `hsla(${p.hue},95%,62%,${a})`;
    else if (p.kind === 'flame') ctx.fillStyle = `rgba(255,${120 + Math.floor(a * 110)},40,${a * 0.85})`;
    else ctx.fillStyle = `hsla(${p.hue},90%,65%,${a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- karts -----------------------------------------------------------------
function drawKart(ctx, kart, time) {
  const { color, trim, helmet } = kart.racer;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Ground shadow.
  ctx.beginPath();
  ctx.ellipse(5, 9, 40, 27, kart.heading, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(18,24,36,0.35)';
  ctx.fill();
  ctx.rotate(kart.heading + (kart.spinTime > 0 ? kart.spinAngle : 0));

  const star = kart.starTime > 0;
  const body = star ? `hsl(${(time * 540) % 360},92%,60%)` : color;

  // Boost flames behind the exhausts.
  if (kart.boostTime > 0 || star) {
    const flick = 26 + Math.random() * 30;
    for (const side of [-13, 13]) {
      const g = ctx.createLinearGradient(-34, side, -34 - flick - 26, side);
      g.addColorStop(0, 'rgba(140,220,255,0.95)');
      g.addColorStop(0.45, 'rgba(255,160,50,0.9)');
      g.addColorStop(1, 'rgba(255,70,30,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-32, side - 7);
      ctx.lineTo(-34 - flick - 30, side);
      ctx.lineTo(-32, side + 7);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Wheels (front pair turns with steering).
  ctx.fillStyle = '#1b1e26';
  for (const [wx, wy, front] of [[24, -27, 1], [24, 27, 1], [-24, -28, 0], [-24, 28, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steer * 0.42);
    ctx.beginPath();
    ctx.roundRect(-13, -8, 26, 16, 6);
    ctx.fill();
    ctx.fillStyle = '#cfd6e4';
    ctx.beginPath();
    ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b1e26';
    ctx.restore();
  }

  // Chassis: nose, side pods, rear wing.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(46, 0);
  ctx.quadraticCurveTo(40, -17, 18, -19);
  ctx.lineTo(-16, -21);
  ctx.quadraticCurveTo(-34, -20, -34, -8);
  ctx.lineTo(-34, 8);
  ctx.quadraticCurveTo(-34, 20, -16, 21);
  ctx.lineTo(18, 19);
  ctx.quadraticCurveTo(40, 17, 46, 0);
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.moveTo(46, 0);
  ctx.quadraticCurveTo(38, -10, 22, -11);
  ctx.lineTo(14, 0);
  ctx.lineTo(22, 11);
  ctx.quadraticCurveTo(38, 10, 46, 0);
  ctx.fill();
  ctx.fillRect(-44, -27, 11, 54);           // rear wing
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-44, -27, 4, 54);
  // Racing stripe.
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillRect(-30, -4, 52, 8);

  // Seat, driver torso, arms to the wheel, helmet with visor.
  ctx.fillStyle = '#262b38';
  ctx.beginPath();
  ctx.roundRect(-24, -15, 30, 30, 9);
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.ellipse(-6, 0, 15, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = trim;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-2, side * 11);
    ctx.lineTo(13, side * 8);
    ctx.stroke();
  }
  ctx.strokeStyle = '#16181f';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(16, 0, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-7, 0, 13.5, 0, Math.PI * 2);
  ctx.fillStyle = star ? `hsl(${(time * 540 + 140) % 360},92%,66%)` : helmet;
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.arc(-7, 0, 13.5, -0.65, 0.65);
  ctx.lineTo(-7, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(20,28,44,0.9)';
  ctx.beginPath();
  ctx.ellipse(2.5, 0, 5.5, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Drift charge sparks at the rear wheels.
  if (kart.drifting && kart.driftCharge > 0.25) {
    const tier = kart.driftCharge > 1.7 ? '#ff9d2e' : kart.driftCharge > 0.75 ? '#57b6ff' : '#dfe9ff';
    ctx.fillStyle = tier;
    for (const side of [-28, 28]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(-30 - Math.random() * 16, side + (Math.random() - 0.5) * 12, 2.6 + Math.random() * 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  // Bubble shield.
  if (kart.shield) {
    ctx.beginPath();
    ctx.arc(kart.x, kart.y, 52 + Math.sin(time * 5) * 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(111,211,255,0.20)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,230,255,0.85)';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(kart.x - 18, kart.y - 20, 13, Math.PI * 0.9, Math.PI * 1.55);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.stroke();
  }
}

// ---- dynamic track furniture ------------------------------------------------
function drawItemBoxes(ctx, boxes, time) {
  for (const box of boxes) {
    if (!box.active) continue;
    const bob = Math.sin(time * 3.2 + box.bob) * 5;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.rotate(Math.sin(time * 2 + box.bob) * 0.16);
    ctx.beginPath();
    ctx.ellipse(0, 30 - bob, 30, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18,24,36,0.3)';
    ctx.fill();
    const g = ctx.createLinearGradient(-26, -26, 26, 26);
    g.addColorStop(0, '#8ef3ff');
    g.addColorStop(0.5, '#3fa7ff');
    g.addColorStop(1, '#7b5cff');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(-27, -27, 54, 54, 13);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 36px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
    ctx.restore();
  }
}

function drawBoostPads(ctx, time) {
  for (const pad of pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.heading);
    const pulse = 0.72 + Math.sin(time * 6) * 0.28;
    ctx.fillStyle = `rgba(255,140,40,${0.5 * pulse})`;
    ctx.beginPath();
    ctx.roundRect(-58, -TRACK_WIDTH * 0.34, 116, TRACK_WIDTH * 0.68, 16);
    ctx.fill();
    ctx.fillStyle = `rgba(255,220,90,${0.95 * pulse})`;
    for (let i = 0; i < 3; i++) {
      const x = -38 + i * 38;
      ctx.beginPath();
      ctx.moveTo(x, -52);
      ctx.lineTo(x + 30, 0);
      ctx.lineTo(x, 52);
      ctx.lineTo(x + 13, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawProjectilesAndHazards(ctx, race, time) {
  for (const h of race.hazards) {
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.beginPath();
    ctx.ellipse(0, 0, 40, 30, 0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(24,20,28,0.88)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-11, -8, 17, 9, 0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(150,120,220,0.55)';
    ctx.fill();
    ctx.restore();
  }
  for (const p of race.projectiles) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.heading);
    ctx.fillStyle = '#e2492f';
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.quadraticCurveTo(8, -13, -16, -10);
    ctx.lineTo(-16, 10);
    ctx.quadraticCurveTo(8, 13, 30, 0);
    ctx.fill();
    ctx.fillStyle = '#fff7e8';
    ctx.beginPath();
    ctx.arc(6, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb03a';
    ctx.beginPath();
    ctx.moveTo(-16, -12); ctx.lineTo(-30, -20); ctx.lineTo(-24, -4); ctx.closePath();
    ctx.moveTo(-16, 12); ctx.lineTo(-30, 20); ctx.lineTo(-24, 4); ctx.closePath();
    ctx.fill();
    const flick = 18 + Math.random() * 22;
    const g = ctx.createLinearGradient(-18, 0, -18 - flick - 16, 0);
    g.addColorStop(0, 'rgba(255,220,120,0.95)');
    g.addColorStop(1, 'rgba(255,80,30,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-17, -7); ctx.lineTo(-20 - flick - 16, 0); ctx.lineTo(-17, 7); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// ---- the world frame ---------------------------------------------------------
// camera = { x, y, angle, viewHeight } — angle rotates the world so the
// player's heading points up-screen.
export function drawWorld(ctx, race, camera, w, h, time) {
  ctx.save();
  ctx.fillStyle = '#4c7a30';
  ctx.fillRect(0, 0, w, h);
  const scale = h / camera.viewHeight;
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);
  ctx.rotate(-camera.angle - Math.PI / 2);
  ctx.translate(-camera.x, -camera.y);
  ctx.drawImage(worldImage(), 0, 0, WORLD.w, WORLD.h);
  drawBoostPads(ctx, time);
  drawProjectilesAndHazards(ctx, race, time);
  drawItemBoxes(ctx, race.boxes, time);
  const sorted = [...race.karts].sort((a, b) => a.progress - b.progress);
  for (const kart of sorted) drawKart(ctx, kart, time);
  drawParticles(ctx, race.particles);

  // Player marker: a bouncing chevron above your kart.
  const player = race.karts[0];
  ctx.save();
  ctx.translate(player.x, player.y - 78 + Math.sin(time * 6) * 6);
  ctx.rotate(camera.angle + Math.PI / 2);
  ctx.fillStyle = '#ffcf3f';
  ctx.strokeStyle = 'rgba(90,50,0,0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 16); ctx.lineTo(-15, -8); ctx.lineTo(15, -8); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();

  // Sunset vignette.
  const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
  v.addColorStop(0, 'rgba(255,150,60,0)');
  v.addColorStop(1, 'rgba(70,25,60,0.30)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

// ---- HUD ---------------------------------------------------------------------
const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

export function formatTime(sec) {
  if (!isFinite(sec)) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, r = 16) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(16,20,34,0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h, 18);
  const sx = (w - 28) / WORLD.w, sy = (h - 28) / WORLD.h;
  const ox = x + 14, oy = y + 14;
  ctx.beginPath();
  const { samples } = CENTERLINE;
  for (let i = 0; i <= samples.length; i += 3) {
    const p = samples[i % samples.length];
    const px = ox + p.x * sx, py = oy + p.y * sy;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#454b5c';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Start tick.
  const s0 = samples[0];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ox + s0.x * sx - 2, oy + s0.y * sy - 8, 4, 16);
  for (const kart of race.karts) {
    ctx.beginPath();
    ctx.arc(ox + kart.x * sx, oy + kart.y * sy, kart.isPlayer ? 7 : 5, 0, Math.PI * 2);
    ctx.fillStyle = kart.racer.color;
    ctx.fill();
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.55)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.6;
    ctx.stroke();
  }
}

export function drawHud(ctx, race, w, h, time) {
  const player = race.karts[0];
  ctx.textBaseline = 'alphabetic';

  // Position + lap, top left.
  panel(ctx, 18, 16, 252, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffcf3f';
  ctx.font = '900 56px Verdana, sans-serif';
  ctx.fillText(ORDINALS[player.position - 1], 36, 78);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '700 22px Verdana, sans-serif';
  ctx.fillText('/ 8', 138, 78);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 27px Verdana, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, race.totalLaps)}/${race.totalLaps}`, 36, 110);

  // Race clock + best lap, top right.
  panel(ctx, w - 238, 16, 220, 104);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px Verdana, sans-serif';
  ctx.fillText(formatTime(race.time), w - 38, 62);
  ctx.font = '700 19px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(`BEST ${formatTime(player.bestLap)}`, w - 38, 94);
  if (player.lastLap > 0) ctx.fillText(`LAST ${formatTime(player.lastLap)}`, w - 38, 116);

  // Item slot, bottom left: roulette spins, then the held item + count.
  panel(ctx, 18, h - 132, 146, 114, 20);
  ctx.textAlign = 'center';
  if (player.roulette > 0) {
    const icons = Object.values(ITEM_DEFS);
    const icon = icons[Math.floor(time * 14) % icons.length].icon;
    ctx.font = '58px Verdana, sans-serif';
    ctx.fillText(icon, 91, h - 52);
  } else if (player.item) {
    const def = ITEM_DEFS[player.item];
    ctx.font = '56px Verdana, sans-serif';
    ctx.fillText(def.icon, 91, h - 62);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 16px Verdana, sans-serif';
    ctx.fillText(def.label.toUpperCase(), 91, h - 32);
    if (player.itemCount > 1) {
      ctx.fillStyle = '#ffcf3f';
      ctx.font = '900 26px Verdana, sans-serif';
      ctx.fillText(`×${player.itemCount}`, 138, h - 96);
    }
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '900 44px Verdana, sans-serif';
    ctx.fillText('?', 91, h - 58);
    ctx.font = '700 15px Verdana, sans-serif';
    ctx.fillText('NO ITEM', 91, h - 32);
  }
  if (player.shield) {
    ctx.font = '26px Verdana, sans-serif';
    ctx.fillText('🫧', 146, h - 112);
  }

  // Speedometer, bottom right.
  const kmh = Math.round(Math.abs(player.speed) * 0.32);
  panel(ctx, w - 196, h - 110, 178, 92, 20);
  ctx.textAlign = 'right';
  ctx.fillStyle = player.boostTime > 0 || player.starTime > 0 ? '#ffb03a' : '#ffffff';
  ctx.font = '900 46px Verdana, sans-serif';
  ctx.fillText(String(kmh), w - 78, h - 52);
  ctx.font = '700 18px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('km/h', w - 36, h - 52);
  // Drift charge bar.
  if (player.drifting || player.driftCharge > 0) {
    const frac = Math.min(1, player.driftCharge / 1.7);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(w - 178, h - 38, 142, 10);
    ctx.fillStyle = player.driftCharge > 1.7 ? '#ff9d2e' : player.driftCharge > 0.75 ? '#57b6ff' : '#dfe9ff';
    ctx.fillRect(w - 178, h - 38, 142 * frac, 10);
  }

  drawMinimap(ctx, race, w - 252, h - 300, 234, 172);

  // Live standings ticker, left edge under the position panel.
  const order = [...race.karts].sort((a, b) => a.position - b.position);
  panel(ctx, 18, 134, 150, 8 * 27 + 14, 14);
  ctx.textAlign = 'left';
  order.forEach((kart, i) => {
    const y = 134 + 30 + i * 27;
    ctx.fillStyle = kart.racer.color;
    ctx.beginPath();
    ctx.arc(42, y - 6, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kart.isPlayer ? '#ffcf3f' : 'rgba(255,255,255,0.88)';
    ctx.font = `${kart.isPlayer ? '900' : '700'} 18px Verdana, sans-serif`;
    ctx.fillText(`${i + 1}. ${kart.racer.name}`, 58, y);
  });

  // Centre announcements.
  ctx.textAlign = 'center';
  if (race.message && race.messageTime > 0) {
    const scale = 1 + Math.max(0, race.messageTime - 1.6) * 0.7;
    ctx.save();
    ctx.translate(w / 2, h * 0.3);
    ctx.scale(scale, scale);
    ctx.font = '900 74px Verdana, sans-serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(70,25,10,0.85)';
    ctx.strokeText(race.message, 0, 0);
    ctx.fillStyle = '#ffcf3f';
    ctx.fillText(race.message, 0, 0);
    ctx.restore();
  }
  if (player.wrongWay && race.state === 'racing') {
    ctx.font = '900 40px Verdana, sans-serif';
    ctx.fillStyle = '#ff5340';
    ctx.fillText('⚠ WRONG WAY!', w / 2, h * 0.42);
  }
  if (race.state === 'countdown') {
    const n = Math.ceil(race.countdown);
    ctx.font = '900 150px Verdana, sans-serif';
    ctx.lineWidth = 18;
    ctx.strokeStyle = 'rgba(70,25,10,0.85)';
    const label = race.countdown > 0.15 ? String(Math.min(3, n)) : 'GO!';
    ctx.strokeText(label, w / 2, h * 0.46);
    ctx.fillStyle = label === 'GO!' ? '#7ed957' : '#ffcf3f';
    ctx.fillText(label, w / 2, h * 0.46);
  }
}

// ---- full screens --------------------------------------------------------------
export function drawTitle(ctx, race, w, h, time) {
  // Whole-circuit overview behind the title.
  const scale = Math.min(w / WORLD.w, h / WORLD.h) * 1.02;
  ctx.fillStyle = '#3f6d2a';
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);
  ctx.translate(-WORLD.w / 2, -WORLD.h / 2);
  ctx.drawImage(worldImage(), 0, 0, WORLD.w, WORLD.h);
  drawItemBoxes(ctx, race.boxes, time);
  for (const kart of race.karts) drawKart(ctx, kart, time);
  ctx.restore();

  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(40,16,50,0.42)');
  shade.addColorStop(0.5, 'rgba(40,16,50,0.05)');
  shade.addColorStop(1, 'rgba(40,16,50,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);

  ctx.textAlign = 'center';
  ctx.font = '900 96px Verdana, sans-serif';
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(80,28,8,0.9)';
  ctx.strokeText('SUNSET KART GP', w / 2, 128);
  const titleGrad = ctx.createLinearGradient(0, 40, 0, 140);
  titleGrad.addColorStop(0, '#ffe14d');
  titleGrad.addColorStop(1, '#ff7a3c');
  ctx.fillStyle = titleGrad;
  ctx.fillText('SUNSET KART GP', w / 2, 128);
  ctx.font = '700 27px Verdana, sans-serif';
  ctx.fillStyle = '#fff7e8';
  ctx.fillText('8 karts · 3 laps · drift for boost · grab items · find the dirt shortcut', w / 2, 172);

  const pulse = 0.75 + Math.sin(time * 4) * 0.25;
  ctx.font = '900 40px Verdana, sans-serif';
  ctx.fillStyle = `rgba(255,207,63,${pulse})`;
  ctx.fillText('PRESS ENTER OR CLICK TO RACE', w / 2, h - 118);
  ctx.font = '700 21px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(255,247,232,0.92)';
  ctx.fillText('Drive: WASD / arrows    Drift: SHIFT or SPACE (release for mini-turbo)    Item: E / CTRL', w / 2, h - 74);
  ctx.fillText('Pause: P    Restart: R    Mute: M', w / 2, h - 42);
}

export function drawResults(ctx, race, w, h) {
  ctx.fillStyle = 'rgba(24,14,38,0.55)';
  ctx.fillRect(0, 0, w, h);
  const pw = 560, ph = 8 * 52 + 190;
  const px = (w - pw) / 2, py = (h - ph) / 2;
  panel(ctx, px, py, pw, ph, 26);
  ctx.textAlign = 'center';
  const player = race.karts[0];
  ctx.font = '900 58px Verdana, sans-serif';
  ctx.fillStyle = '#ffcf3f';
  ctx.fillText(player.position === 1 ? '🏆 YOU WIN!' : `FINISHED ${ORDINALS[player.position - 1]}`, w / 2, py + 78);
  ctx.font = '700 22px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(255,247,232,0.9)';
  ctx.fillText(`Your time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)}`, w / 2, py + 116);

  const order = [...race.karts].sort((a, b) => a.position - b.position);
  order.forEach((kart, i) => {
    const y = py + 172 + i * 52;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,207,63,0.18)';
      ctx.beginPath();
      ctx.roundRect(px + 22, y - 36, pw - 44, 46, 12);
      ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px Verdana, sans-serif';
    ctx.fillText(`${i + 1}.`, px + 44, y);
    ctx.fillStyle = kart.racer.color;
    ctx.beginPath();
    ctx.arc(px + 112, y - 9, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kart.isPlayer ? '#ffcf3f' : '#ffffff';
    ctx.fillText(kart.racer.name, px + 140, y);
    ctx.textAlign = 'right';
    ctx.font = '700 24px Verdana, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : 'racing…', px + pw - 44, y);
  });
  ctx.textAlign = 'center';
  ctx.font = '900 28px Verdana, sans-serif';
  ctx.fillStyle = '#ffcf3f';
  ctx.fillText('PRESS ENTER TO RACE AGAIN', w / 2, py + ph - 30);
}

export function drawPause(ctx, w, h) {
  ctx.fillStyle = 'rgba(16,14,30,0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.font = '900 72px Verdana, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PAUSED', w / 2, h / 2 - 10);
  ctx.font = '700 24px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(255,247,232,0.9)';
  ctx.fillText('P to resume · R to restart', w / 2, h / 2 + 42);
}

export { LAP_LENGTH };
