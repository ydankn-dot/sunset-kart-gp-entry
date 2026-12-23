// Items: glowing boxes on the racing line, a position-weighted roulette
// (trailing karts draw stronger comebacks), and the five things a box can
// hold — pepper boosts, a homing comet rocket, slip oil, a bubble shield
// and a turbo star.

import { grantBoost, spinOut } from './kart.js';
import { itemBoxPositions, nearestSample } from './track.js';

export const ITEM_DEFS = {
  pepper: { label: 'Pepper Boost', icon: '🔥', color: '#ff5340' },
  rocket: { label: 'Comet Rocket', icon: '🚀', color: '#ffb03a' },
  oil: { label: 'Slip Oil', icon: '💦', color: '#8d6e63' },
  shield: { label: 'Bubble Shield', icon: '🫧', color: '#6fd3ff' },
  star: { label: 'Turbo Star', icon: '⭐', color: '#ffe14d' },
};

// Weighted by race position: leaders get defence, the back gets comebacks.
const TABLES = [
  [['pepper', 3], ['oil', 4], ['shield', 3]],
  [['pepper', 4], ['rocket', 2], ['oil', 2], ['shield', 2]],
  [['pepper', 4], ['rocket', 3], ['oil', 1], ['shield', 1], ['star', 1]],
  [['pepper', 3], ['rocket', 4], ['star', 2], ['shield', 1]],
  [['pepper', 3], ['rocket', 3], ['star', 3], ['shield', 1]],
  [['pepper', 2], ['rocket', 3], ['star', 4], ['shield', 1]],
  [['pepper', 2], ['rocket', 3], ['star', 5]],
  [['pepper', 2], ['rocket', 3], ['star', 5]],
];

export function rollItem(position) {
  const table = TABLES[Math.max(0, Math.min(7, position - 1))];
  let total = 0;
  for (const [, w] of table) total += w;
  let r = Math.random() * total;
  for (const [item, w] of table) { r -= w; if (r <= 0) return item; }
  return 'pepper';
}

export function makeItemBoxes() {
  return itemBoxPositions().map((p, i) => ({ ...p, id: i, active: true, respawn: 0, bob: Math.random() * 6.28 }));
}

// Fire the held item. Returns an event name for sound/HUD feedback.
export function useItem(kart, race) {
  if (!kart.item || kart.spinTime > 0 || kart.roulette > 0) return null;
  const item = kart.item;
  if (item === 'pepper') {
    grantBoost(kart, 1.34, 1.05);
    kart.itemCount -= 1;
    if (kart.itemCount <= 0) kart.item = null;
    return 'boost';
  }
  kart.item = null;
  kart.itemCount = 0;
  if (item === 'rocket') {
    const fx = Math.cos(kart.heading), fy = Math.sin(kart.heading);
    race.projectiles.push({
      kind: 'rocket', owner: kart,
      x: kart.x + fx * 46, y: kart.y + fy * 46,
      heading: kart.heading, speed: 760, life: 6, progress: kart.progress,
      sampleIndex: kart.sampleIndex,
    });
    return 'rocket';
  }
  if (item === 'oil') {
    const fx = Math.cos(kart.heading), fy = Math.sin(kart.heading);
    race.hazards.push({ kind: 'oil', x: kart.x - fx * 52, y: kart.y - fy * 52, life: 26, armTime: 0.8, owner: kart });
    return 'oil';
  }
  if (item === 'shield') { kart.shield = true; return 'shield'; }
  if (item === 'star') { kart.starTime = 6.5; return 'star'; }
  return null;
}

export function giveItem(kart) {
  kart.roulette = 0.85;
  kart.pendingItem = rollItem(kart.position);
}

// Per-frame item world: boxes, roulette timers, rockets, oil slicks.
export function stepItems(race, dt, events) {
  for (const box of race.boxes) {
    if (!box.active) {
      box.respawn -= dt;
      if (box.respawn <= 0) box.active = true;
      continue;
    }
    for (const kart of race.karts) {
      if (kart.finished || kart.item || kart.roulette > 0) continue;
      const dx = kart.x - box.x, dy = kart.y - box.y;
      if (dx * dx + dy * dy < 52 * 52) {
        box.active = false;
        box.respawn = 6;
        giveItem(kart);
        events.push({ type: 'pickup', kart, x: box.x, y: box.y });
        break;
      }
    }
  }

  for (const kart of race.karts) {
    if (kart.roulette > 0) {
      kart.roulette -= dt;
      if (kart.roulette <= 0) {
        kart.item = kart.pendingItem;
        kart.itemCount = kart.item === 'pepper' ? 3 : 1;
        kart.pendingItem = null;
        events.push({ type: 'itemReady', kart });
      }
    }
  }

  // Comet rockets: follow the track, home on the kart ahead of the owner.
  race.projectiles = race.projectiles.filter((p) => {
    p.life -= dt;
    if (p.life <= 0) return false;
    const near = nearestSample(p.x, p.y, p.sampleIndex);
    p.sampleIndex = near.index;
    let ds = near.s - (p.lastS ?? near.s);
    if (ds > 4000) ds -= 8000;
    if (ds < -4000) ds += 8000;
    p.progress += ds;
    p.lastS = near.s;

    let target = null, bestGap = Infinity;
    for (const kart of race.karts) {
      if (kart === p.owner || kart.finished) continue;
      const gap = kart.progress - p.progress;
      if (gap > -40 && gap < bestGap) { bestGap = gap; target = kart; }
    }
    let desired = Math.atan2(near.sample.ty, near.sample.tx);
    if (target && bestGap < 1500) desired = Math.atan2(target.y - p.y, target.x - p.x);
    let diff = desired - p.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.heading += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff * 3.2 * dt * 4));
    p.x += Math.cos(p.heading) * p.speed * dt;
    p.y += Math.sin(p.heading) * p.speed * dt;
    events.push({ type: 'rocketTrail', x: p.x, y: p.y });

    for (const kart of race.karts) {
      if (kart === p.owner || kart.finished) continue;
      const dx = kart.x - p.x, dy = kart.y - p.y;
      if (dx * dx + dy * dy < 46 * 46) {
        const result = spinOut(kart);
        events.push({ type: result === 'shield' ? 'shieldBlock' : 'hit', kart, x: p.x, y: p.y });
        return false;
      }
    }
    if (Math.abs(near.lateral) > 340) {
      events.push({ type: 'rocketCrash', x: p.x, y: p.y });
      return false;
    }
    return true;
  });

  race.hazards = race.hazards.filter((h) => {
    h.life -= dt;
    h.armTime -= dt;
    if (h.life <= 0) return false;
    if (h.armTime > 0) return true;
    for (const kart of race.karts) {
      if (kart.finished || kart.spinTime > 0) continue;
      const dx = kart.x - h.x, dy = kart.y - h.y;
      if (dx * dx + dy * dy < 44 * 44) {
        const result = spinOut(kart);
        events.push({ type: result === 'shield' ? 'shieldBlock' : 'slip', kart, x: h.x, y: h.y });
        return false;
      }
    }
    return true;
  });
}
