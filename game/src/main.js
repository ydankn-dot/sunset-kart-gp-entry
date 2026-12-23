// Sunset Kart GP — race flow and the main loop. States: title (circuit
// overview), countdown on the grid, racing, results. The player drives with
// WASD/arrows, drifts with Shift/Space, fires items with E/Ctrl; seven AI
// rivals race the same line, use items and fight for the win over 3 laps.

import { LAP_LENGTH, gridSlot, sampleAt } from './track.js';
import { RACERS, aiInput, collideKarts, makeKart, stepKart } from './kart.js';
import { makeItemBoxes, stepItems, useItem } from './items.js';
import {
  drawHud, drawPause, drawResults, drawTitle, drawWorld,
  makeParticles, spawnParticles, stepParticles,
} from './render.js';
import { initAudio, sfx, toggleMute, updateEngine } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

let W = 1280, H = 720;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const TOTAL_LAPS = 3;
const race = {
  state: 'title',
  karts: [], boxes: [], projectiles: [], hazards: [], particles: makeParticles(),
  time: 0, countdown: 0, countdownBeep: 4,
  message: '', messageTime: 0,
  totalLaps: TOTAL_LAPS,
  camera: { x: 0, y: 0, angle: 0, viewHeight: 1180 },
  autopilot: false,
};

function resetRace() {
  race.karts = RACERS.map((racer, i) => makeKart(racer, gridSlot(i), i === 0));
  race.boxes = makeItemBoxes();
  race.projectiles = [];
  race.hazards = [];
  race.particles = makeParticles();
  race.time = 0;
  race.message = '';
  race.messageTime = 0;
  updatePositions();
  snapCamera();
}

function snapCamera() {
  const p = race.karts[0];
  race.camera.x = p.x;
  race.camera.y = p.y;
  race.camera.angle = p.heading;
}

function startCountdown() {
  resetRace();
  race.state = 'countdown';
  race.countdown = 3.4;
  race.countdownBeep = 4;
  statusEl.textContent = 'On the grid. Race starting.';
}

function announce(text) {
  race.message = text;
  race.messageTime = 2.1;
}

function updatePositions() {
  const order = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((kart, i) => { kart.position = i + 1; });
}

// ---- input -------------------------------------------------------------------
const keys = new Set();
let itemQueued = false;

function playerInput() {
  if (race.autopilot) return aiInput(race.karts[0], race, 1 / 60);
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  const up = keys.has('ArrowUp') || keys.has('KeyW');
  const down = keys.has('ArrowDown') || keys.has('KeyS');
  return {
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    throttle: up ? 1 : 0,
    brake: down,
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Space'),
  };
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  initAudio();
  if (e.repeat) { keys.add(e.code); return; }
  keys.add(e.code);
  if (e.code === 'KeyE' || e.code === 'ControlLeft' || e.code === 'ControlRight') itemQueued = true;
  if (e.code === 'KeyM') toggleMute();
  if (race.state === 'title' && (e.code === 'Enter' || e.code === 'Space')) startCountdown();
  else if (race.state === 'results' && e.code === 'Enter') startCountdown();
  else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (race.state === 'racing') race.state = 'paused';
    else if (race.state === 'paused') race.state = 'racing';
  } else if (e.code === 'KeyR' && race.state !== 'title') startCountdown();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('pointerdown', () => {
  initAudio();
  if (race.state === 'title' || race.state === 'results') startCountdown();
});

// ---- simulation ----------------------------------------------------------------
function handleEvents(events) {
  for (const ev of events) {
    const mine = ev.kart && ev.kart.isPlayer;
    if (ev.type === 'pickup') {
      spawnParticles(race.particles, ev.x, ev.y, 'spark', 14);
      if (mine) sfx.pickup();
    } else if (ev.type === 'itemReady') {
      if (mine) sfx.itemReady();
    } else if (ev.type === 'hit' || ev.type === 'rocketCrash') {
      spawnParticles(race.particles, ev.x, ev.y, 'burst', 26);
      spawnParticles(race.particles, ev.x, ev.y, 'smoke', 8);
      sfx.hit();
      if (mine) announce('SPUN OUT!');
    } else if (ev.type === 'slip') {
      spawnParticles(race.particles, ev.x, ev.y, 'burst', 12);
      sfx.slip();
      if (mine) announce('SLIPPED!');
    } else if (ev.type === 'shieldBlock') {
      spawnParticles(race.particles, ev.x, ev.y, 'spark', 18);
      sfx.shield();
      if (mine) announce('SHIELD BLOCKED IT!');
    } else if (ev.type === 'rocketTrail') {
      spawnParticles(race.particles, ev.x, ev.y, 'flame', 1);
    }
  }
}

function stepRace(dt) {
  race.time += dt;
  const events = [];

  for (const kart of race.karts) {
    let input;
    if (kart.finished) {
      input = aiInput(kart, race, dt); // victory cruise
      input.throttle = 0.55;
    } else if (kart.isPlayer) {
      input = playerInput();
      if (itemQueued) {
        itemQueued = false;
        const used = useItem(kart, race);
        if (used === 'boost') sfx.boost();
        else if (used === 'rocket') sfx.rocket();
        else if (used === 'star') sfx.star();
        else if (used === 'shield') sfx.shield();
      }
    } else {
      input = aiInput(kart, race, dt);
      kart.aiItemTimer -= dt;
      if (kart.item && kart.aiItemTimer <= 0) {
        useItem(kart, race);
        kart.aiItemTimer = 3 + Math.random() * 6;
      }
    }
    const wasDrifting = kart.drifting;
    const chargeBefore = kart.driftCharge;
    stepKart(kart, input, dt);
    if (wasDrifting && !kart.drifting && chargeBefore > 0.75 && kart.isPlayer) sfx.boost();
    if (kart.drifting && Math.random() < 0.75) {
      spawnParticles(race.particles, kart.x - Math.cos(kart.heading) * 30, kart.y - Math.sin(kart.heading) * 30, 'smoke', 1);
    }
    if ((kart.boostTime > 0 || kart.starTime > 0) && Math.random() < 0.8) {
      spawnParticles(race.particles, kart.x - Math.cos(kart.heading) * 40, kart.y - Math.sin(kart.heading) * 40, 'flame', 1);
    }
    if (kart.starTime > 0 && Math.random() < 0.6) {
      spawnParticles(race.particles, kart.x, kart.y, 'spark', 1);
    }
  }
  collideKarts(race.karts);
  stepItems(race, dt, events);
  handleEvents(events);
  updatePositions();

  // Lap and finish bookkeeping from unwrapped progress.
  for (const kart of race.karts) {
    const lapNow = Math.floor(kart.progress / LAP_LENGTH) + 1;
    if (!kart.finished && lapNow > kart.lap) {
      const lapTime = race.time - kart.lapStart;
      if (kart.lap >= 1 && lapTime > 8) {
        kart.lastLap = lapTime;
        kart.bestLap = Math.min(kart.bestLap, lapTime);
      }
      kart.lapStart = race.time;
      kart.lap = lapNow;
      if (kart.isPlayer) {
        if (lapNow === TOTAL_LAPS) { announce('FINAL LAP!'); sfx.lap(); }
        else if (lapNow < TOTAL_LAPS) { announce(`LAP ${lapNow}`); sfx.lap(); }
      }
    }
    if (!kart.finished && kart.progress >= TOTAL_LAPS * LAP_LENGTH) {
      kart.finished = true;
      kart.finishTime = race.time;
      if (kart.isPlayer) {
        race.state = 'results';
        sfx.fanfare();
        spawnParticles(race.particles, kart.x, kart.y, 'burst', 60);
        statusEl.textContent = `Finished ${kart.position} of 8.`;
      }
    }
  }
  // Everyone else gets a projected finish once the player is done, so the
  // standings table is complete; AI karts keep cruising behind the panel.
  if (race.state === 'results') {
    for (const kart of race.karts) {
      if (!kart.finished) {
        kart.finished = true;
        kart.finishTime = race.time + Math.max(0.4, (TOTAL_LAPS * LAP_LENGTH - kart.progress) / 430);
      }
    }
    updatePositions();
  }
}

function stepCamera(dt) {
  const p = race.karts[0];
  const look = 130;
  const tx = p.x + Math.cos(p.heading) * look;
  const ty = p.y + Math.sin(p.heading) * look;
  const k = 1 - Math.exp(-5.2 * dt);
  race.camera.x += (tx - race.camera.x) * k;
  race.camera.y += (ty - race.camera.y) * k;
  let diff = p.heading - race.camera.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  race.camera.angle += diff * (1 - Math.exp(-3.4 * dt));
  const targetHeight = 1120 + Math.min(260, Math.abs(p.speed) * 0.34);
  race.camera.viewHeight += (targetHeight - race.camera.viewHeight) * Math.min(1, dt * 2);
}

// ---- photo scenes (?shot=grid|race|drift|finish) -------------------------------
// Staged moments for the entry screenshots: real simulation, autopilot on,
// frozen at a photogenic frame. Not linked from the title screen.
function stageShot(name) {
  resetRace();
  race.autopilot = true;
  if (name === 'grid') {
    race.state = 'countdown';
    race.countdown = 2.2;
    race.karts[0].item = 'rocket'; race.karts[0].itemCount = 1;
    snapCamera();
    window.__shotReady = true;
    return;
  }
  race.state = 'racing';
  const spread = { race: 0.34, drift: 0.585, finish: 0.985 }[name] ?? 0.34;
  const lapsDone = name === 'finish' ? TOTAL_LAPS - 1 : 1;
  race.karts.forEach((kart, i) => {
    const back = name === 'finish'
      ? (i === 0 ? 0 : -i * 185 - (i % 3) * 70)
      : (i === 0 ? 0 : (i - 3.5) * 195 + (i % 3) * 70);
    const s = (lapsDone + spread) * LAP_LENGTH + back;
    const p = sampleAt(s);
    const off = ((i * 37) % 5 - 2) * 42;
    kart.x = p.x + p.nx * off;
    kart.y = p.y + p.ny * off;
    kart.heading = Math.atan2(p.ty, p.tx);
    kart.vx = p.tx * 470; kart.vy = p.ty * 470;
    kart.progress = s;
    kart.lastS = ((s % LAP_LENGTH) + LAP_LENGTH) % LAP_LENGTH;
    kart.lap = lapsDone + 1;
    kart.sampleIndex = -1;
  });
  const player = race.karts[0];
  player.item = name === 'drift' ? 'pepper' : 'rocket';
  player.itemCount = name === 'drift' ? 3 : 1;
  if (name === 'race') {
    // A comet rocket already hunting the kart ahead, oil on the line behind.
    const p = sampleAt(player.progress + 700);
    race.projectiles.push({
      kind: 'rocket', owner: race.karts[3], x: p.x, y: p.y,
      heading: Math.atan2(p.ty, p.tx), speed: 760, life: 5,
      progress: player.progress + 700, sampleIndex: -1,
    });
    const oil = sampleAt(player.progress - 300);
    race.hazards.push({ kind: 'oil', x: oil.x + oil.nx * 60, y: oil.y + oil.ny * 60, life: 26, armTime: 0, owner: race.karts[5] });
    race.karts[2].shield = true;
  }
  if (name === 'drift') {
    player.drifting = true;
    player.driftDir = 1;
    player.driftCharge = 1.9;
    player.boostTime = 0.9;
    player.boostPower = 1.3;
  }
  race.time = name === 'finish' ? 82.6 : 55.9;
  player.bestLap = 27.4;
  player.lastLap = 27.9;
  player.lapStart = race.time - 27.5;
  updatePositions();
  snapCamera();
  // Let the pack settle into a natural formation before the shutter.
  for (let i = 0; i < 38; i++) stepRace(1 / 60);
  if (name === 'drift') {
    // Hold the slide for the camera: nose tucked in, orange sparks flying.
    player.drifting = true;
    player.driftDir = 1;
    player.driftCharge = 1.95;
    player.heading += 0.42;
    for (let i = 0; i < 16; i++) {
      spawnParticles(race.particles,
        player.x - Math.cos(player.heading) * 34 + (Math.random() - 0.5) * 30,
        player.y - Math.sin(player.heading) * 34 + (Math.random() - 0.5) * 30,
        'smoke', 1);
    }
  }
  snapCamera();
  window.__shotReady = true;
}

// ---- main loop -------------------------------------------------------------------
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
resetRace();
if (shot) stageShot(shot);

let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const time = now / 1000;
  if (race.messageTime > 0) race.messageTime -= dt;

  if (race.state === 'countdown') {
    race.countdown -= dt;
    const beep = Math.ceil(race.countdown);
    if (beep < race.countdownBeep && beep >= 0) {
      race.countdownBeep = beep;
      sfx.countdown(beep === 0);
    }
    // Revving on the grid: karts shiver, exhausts puff.
    for (const kart of race.karts) {
      if (Math.random() < 0.3) {
        spawnParticles(race.particles, kart.x - Math.cos(kart.heading) * 40, kart.y - Math.sin(kart.heading) * 40, 'smoke', 1);
      }
    }
    if (race.countdown <= -0.55) {
      race.state = 'racing';
      race.time = 0;
      for (const kart of race.karts) kart.lapStart = 0;
      announce('GO!');
    }
  } else if (race.state === 'racing' || race.state === 'results') {
    accumulator += dt;
    const step = 1 / 120;
    let guard = 0;
    while (accumulator >= step && guard++ < 24) {
      stepRace(step);
      accumulator -= step;
    }
    stepCamera(dt);
  }
  stepParticles(race.particles, dt);

  const player = race.karts[0];
  updateEngine(player.speed, playerInput().throttle, player.drifting,
    race.state === 'racing' || race.state === 'countdown');

  if (race.state === 'title') {
    drawTitle(ctx, race, W, H, time);
  } else {
    drawWorld(ctx, race, race.camera, W, H, time);
    drawHud(ctx, race, W, H, time);
    if (race.state === 'results') drawResults(ctx, race, W, H);
    if (race.state === 'paused') drawPause(ctx, W, H);
  }
}
requestAnimationFrame(frame);
