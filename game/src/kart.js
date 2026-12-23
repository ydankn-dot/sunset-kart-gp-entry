// Kart physics and the AI drivers. A kart is a heading plus a velocity
// vector; grip eats the sideways part of the velocity, which is what makes
// drifting work: hold drift while steering and grip drops, the kart slides,
// charge builds, and releasing fires a mini-turbo.

import { LAP_LENGTH, TRACK_WIDTH, nearestSample, sampleAt, surfaceAt } from './track.js';

export const RACERS = [
  { name: 'YOU', color: '#ffcf3f', trim: '#e2492f', helmet: '#fff3d6', skill: 1 },
  { name: 'PIP', color: '#3fa7ff', trim: '#14509e', helmet: '#dff1ff', skill: 0.965 },
  { name: 'MOMO', color: '#ff6fa5', trim: '#b02a5e', helmet: '#ffe3ee', skill: 0.95 },
  { name: 'BRUNO', color: '#7ed957', trim: '#2e7d32', helmet: '#eaffdd', skill: 0.94 },
  { name: 'ZIGGY', color: '#b388ff', trim: '#5e35b1', helmet: '#efe6ff', skill: 0.93 },
  { name: 'TILLY', color: '#ffb03a', trim: '#c25e10', helmet: '#fff0da', skill: 0.92 },
  { name: 'ORLO', color: '#4dd0c4', trim: '#147d74', helmet: '#dcfffa', skill: 0.91 },
  { name: 'NIB', color: '#f2f2f2', trim: '#616161', helmet: '#ffffff', skill: 0.9 },
];

const TOP_SPEED = 560;          // world units per second on asphalt
const ACCEL = 430;
const BRAKE = 620;
const REVERSE_TOP = 170;
const STEER_RATE = 2.55;        // radians per second at full lock

export function makeKart(racer, slot, isPlayer) {
  return {
    racer, isPlayer,
    x: slot.x, y: slot.y, heading: slot.heading,
    vx: 0, vy: 0, speed: 0,
    steer: 0, throttle: 0, braking: false, wantDrift: false,
    drifting: false, driftDir: 0, driftCharge: 0,
    boostTime: 0, boostPower: 0,
    spinTime: 0, spinAngle: 0,
    starTime: 0, shield: false,
    item: null, itemCount: 0, roulette: 0,
    lap: 1, progress: slot.s, lastS: slot.s, sampleIndex: -1,
    lateral: 0, surface: 'asphalt', offTrack: false,
    finished: false, finishTime: 0, lapStart: 0, bestLap: Infinity, lastLap: 0,
    position: 8, wrongWay: false,
    aiOffset: (Math.random() * 2 - 1) * TRACK_WIDTH * 0.26,
    aiWobble: Math.random() * Math.PI * 2,
    aiItemTimer: 2 + Math.random() * 4,
    stuckTime: 0, wheelSpin: 0,
  };
}

export function forwardSpeed(kart) {
  return kart.vx * Math.cos(kart.heading) + kart.vy * Math.sin(kart.heading);
}

function applyBoost(kart, power, seconds) {
  kart.boostPower = Math.max(kart.boostPower, power);
  kart.boostTime = Math.max(kart.boostTime, seconds);
}

export function grantBoost(kart, power, seconds) { applyBoost(kart, power, seconds); }

export function spinOut(kart) {
  if (kart.starTime > 0) return false;
  if (kart.shield) { kart.shield = false; return 'shield'; }
  kart.spinTime = 1.15;
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.item = null; kart.itemCount = 0;
  return true;
}

// One physics step. input = { steer: -1..1, throttle: 0..1, brake, drift }
export function stepKart(kart, input, dt) {
  const near = nearestSample(kart.x, kart.y, kart.sampleIndex);
  kart.sampleIndex = near.index;
  kart.lateral = near.lateral;
  kart.surface = surfaceAt(kart.x, kart.y, near);
  kart.offTrack = kart.surface === 'grass';

  // Lap progress: unwrap the arc position so it grows monotonically.
  let ds = near.s - kart.lastS;
  if (ds > LAP_LENGTH / 2) ds -= LAP_LENGTH;
  if (ds < -LAP_LENGTH / 2) ds += LAP_LENGTH;
  if (Math.abs(ds) < 400) kart.progress += ds;
  kart.lastS = near.s;
  kart.wrongWay = forwardSpeed(kart) > 60 && ds < -0.5;

  const fx = Math.cos(kart.heading), fy = Math.sin(kart.heading);
  let fwd = kart.vx * fx + kart.vy * fy;
  let lat = -kart.vx * fy + kart.vy * fx;

  if (kart.spinTime > 0) {
    kart.spinTime -= dt;
    kart.spinAngle += dt * 11;
    fwd *= Math.exp(-2.6 * dt);
    lat *= Math.exp(-2.6 * dt);
    input = { steer: 0, throttle: 0, brake: false, drift: false };
  } else {
    kart.spinAngle = 0;
  }

  // Drift state: needs speed, steering and the drift button held.
  const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && fwd > 240 && kart.spinTime <= 0;
  if (wantDrift && !kart.drifting) {
    kart.drifting = true;
    kart.driftDir = Math.sign(input.steer);
    kart.driftCharge = 0;
    fwd += 26; // the little hop-and-settle kick
  }
  if (kart.drifting) {
    if (!input.drift || fwd < 150) {
      // Release: mini-turbo tiers by charge.
      if (kart.driftCharge > 1.7) applyBoost(kart, 1.32, 1.15);
      else if (kart.driftCharge > 0.75) applyBoost(kart, 1.2, 0.7);
      kart.drifting = false;
      kart.driftCharge = 0;
    } else {
      kart.driftCharge += dt * (0.75 + Math.abs(input.steer) * 0.45);
    }
  }

  // Steering: sharper while drifting, calmer at top speed.
  const speedFactor = Math.min(1, Math.abs(fwd) / 220);
  let steerRate = STEER_RATE * speedFactor * (1 - Math.min(0.34, Math.abs(fwd) / 2400));
  if (kart.drifting) steerRate *= 1.28;
  const steerInput = kart.drifting
    ? kart.driftDir * (0.62 + 0.38 * Math.max(0, input.steer * kart.driftDir))
    : input.steer;
  kart.heading += steerInput * steerRate * dt * (fwd < 0 ? -1 : 1);
  kart.steer += (input.steer - kart.steer) * Math.min(1, dt * 10);

  // Engine, brakes, surface drag and boosts decide the top speed.
  let top = TOP_SPEED * (kart.isPlayer ? 1 : kart.racer.skill);
  if (kart.surface === 'grass') top *= kart.starTime > 0 ? 0.92 : 0.52;
  if (kart.surface === 'dirt') top *= 0.8;
  if (kart.boostTime > 0) { top *= kart.boostPower; kart.boostTime -= dt; if (kart.boostTime <= 0) kart.boostPower = 0; }
  if (kart.starTime > 0) { top *= 1.24; kart.starTime -= dt; }

  if (input.throttle > 0) {
    const pull = ACCEL * input.throttle * (kart.boostTime > 0 ? 1.7 : 1);
    fwd += pull * dt * Math.max(0.12, 1 - fwd / (top * 1.22));
  }
  if (input.brake) {
    if (fwd > 30) fwd -= BRAKE * dt;
    else fwd = Math.max(-REVERSE_TOP, fwd - ACCEL * 0.55 * dt);
  }
  // Rolling drag pulls speed toward the surface top speed.
  const drag = kart.offTrack && kart.starTime <= 0 ? 1.5 : 0.32;
  if (fwd > top) fwd += (top - fwd) * Math.min(1, drag * 2.4 * dt);
  else fwd -= fwd * 0.16 * dt;

  // Grip: kill lateral velocity. Drifting keeps a healthy slide alive.
  const grip = kart.drifting ? 2.1 : 9.5;
  lat *= Math.exp(-grip * dt);
  if (kart.drifting) lat += kart.driftDir * fwd * 0.34 * dt;

  const nfx = Math.cos(kart.heading), nfy = Math.sin(kart.heading);
  kart.vx = nfx * fwd - nfy * lat;
  kart.vy = nfy * fwd + nfx * lat;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = fwd;
  kart.wheelSpin += fwd * dt * 0.09;
}

// AI driver: aim at a point on the racing line ahead, brake for curvature,
// drift the tight ones, and use items on a timer. Rubber-banding is gentle
// and only far from the player, so races stay honest up close.
export function aiInput(kart, race, dt) {
  const lookahead = 190 + Math.max(0, kart.speed) * 0.52;
  kart.aiWobble += dt * 0.35;
  const offset = kart.aiOffset + Math.sin(kart.aiWobble) * 26;
  const target = sampleAt(kart.progress + lookahead);
  const tx = target.x + target.nx * offset;
  const ty = target.y + target.ny * offset;
  const desired = Math.atan2(ty - kart.y, tx - kart.x);
  let diff = desired - kart.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  // Curvature ahead: how much the tangent turns over the next stretch.
  const ahead = sampleAt(kart.progress + 430);
  const here = sampleAt(kart.progress + 60);
  let bend = Math.atan2(ahead.ty, ahead.tx) - Math.atan2(here.ty, here.tx);
  while (bend > Math.PI) bend -= Math.PI * 2;
  while (bend < -Math.PI) bend += Math.PI * 2;

  const player = race.karts[0];
  const gap = kart.progress - player.progress;
  let pace = 1;
  if (gap < -2600) pace = 1.045;
  else if (gap > 2600) pace = 0.965;

  const cornerSpeed = 560 * pace * Math.max(0.42, 1 - Math.abs(bend) * 0.85);
  const brake = kart.speed > cornerSpeed + 60 && Math.abs(diff) > 0.24;
  const drift = Math.abs(bend) > 0.62 && kart.speed > 330 && Math.abs(diff) > 0.3;

  // Recovery: if barely moving and pointing away, reverse out.
  if (Math.abs(kart.speed) < 40 && race.state === 'racing') kart.stuckTime += dt;
  else kart.stuckTime = 0;
  if (kart.stuckTime > 1.6) {
    return { steer: -Math.sign(diff) || 1, throttle: 0, brake: true, drift: false };
  }
  return {
    steer: Math.max(-1, Math.min(1, diff * 2.1)),
    throttle: brake ? 0.25 : 1,
    brake,
    drift,
  };
}

// Kart-to-kart bumps: soft circle push-apart with a speed exchange, and a
// star kart simply shoves everyone else aside.
export function collideKarts(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = 54;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (min - d) / 2;
      const ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        const impulse = -rel * 0.55;
        a.vx -= ux * impulse; a.vy -= uy * impulse;
        b.vx += ux * impulse; b.vy += uy * impulse;
      }
      if (a.starTime > 0 && b.spinTime <= 0) spinOut(b);
      if (b.starTime > 0 && a.spinTime <= 0) spinOut(a);
    }
  }
}
