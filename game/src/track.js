// Sunset Kart GP — the circuit: a closed spline through hand-placed control
// points, sampled into a centerline with arc-length positions. Everything
// that needs "where am I on the lap" (positions, laps, AI steering, the
// minimap) reads from this one table.

export const TRACK_WIDTH = 250;          // asphalt width in world units
export const WORLD = { w: 4600, h: 3400 };

// Control points of the lap, clockwise from the start straight. The shape
// mixes a long back straight, a sweeping S, a tight hairpin (with a dirt
// shortcut across its throat) and a final kink onto the start/finish.
const CONTROL = [
  [1500, 2780], [2350, 2820], [3200, 2760], [3850, 2450], [3980, 1980],
  [3680, 1620], [3120, 1500], [2680, 1720], [2380, 2050], [2050, 2080],
  [1780, 1820], [1850, 1420], [2250, 1080], [2850, 920], [3380, 980],
  [3620, 700], [3300, 430], [2680, 420], [2050, 560], [1500, 520],
  [980, 700], [700, 1120], [760, 1620], [1080, 1980], [1050, 2420],
  [1200, 2700],
];

// The dirt shortcut: a chord that cuts the hairpin around control points
// 8-10. Slower surface, much shorter line — worth it with a boost.
export const SHORTCUT = { ax: 2620, ay: 1780, bx: 1900, by: 1960, width: 150 };

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

const SAMPLES_PER_SEGMENT = 26;

function buildCenterline() {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j++) {
      pts.push(catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT));
    }
  }
  // Arc lengths, tangents and normals for every sample.
  const samples = [];
  let length = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[(i + 1) % pts.length];
    if (i > 0) length += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
    const dx = nx - x, dy = ny - y, d = Math.hypot(dx, dy) || 1;
    samples.push({ x, y, s: length, tx: dx / d, ty: dy / d, nx: -dy / d, ny: dx / d });
  }
  const total = length + Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
  return { samples, total };
}

export const CENTERLINE = buildCenterline();
export const LAP_LENGTH = CENTERLINE.total;

// Sample nearest to arc position s (wraps), plus fractional interpolation.
export function sampleAt(s) {
  const { samples, total } = CENTERLINE;
  let wrapped = ((s % total) + total) % total;
  let lo = 0, hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].s < wrapped) lo = mid + 1; else hi = mid;
  }
  const b = samples[lo];
  const a = samples[(lo - 1 + samples.length) % samples.length];
  const segLen = (b.s - a.s + total) % total || 1;
  const f = ((wrapped - a.s + total) % total) / segLen;
  return {
    x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f,
    tx: a.tx + (b.tx - a.tx) * f, ty: a.ty + (b.ty - a.ty) * f,
    nx: a.nx + (b.nx - a.nx) * f, ny: a.ny + (b.ny - a.ny) * f,
    index: lo,
  };
}

// Nearest centerline sample to a world point, searching a window around a
// hint index first (karts move continuously, so the hint is almost always
// right) and falling back to a coarse global scan when it is not.
export function nearestSample(x, y, hint = -1) {
  const { samples } = CENTERLINE;
  const n = samples.length;
  let best = -1, bestD2 = Infinity;
  const consider = (i) => {
    const p = samples[((i % n) + n) % n];
    const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d2 < bestD2) { bestD2 = d2; best = ((i % n) + n) % n; }
  };
  if (hint >= 0) {
    for (let k = -70; k <= 70; k += 2) consider(hint + k);
    if (bestD2 > 700 * 700) { best = -1; bestD2 = Infinity; }
  }
  if (best < 0) {
    for (let i = 0; i < n; i += 6) consider(i);
    const coarse = best;
    for (let k = -8; k <= 8; k++) consider(coarse + k);
  }
  const p = samples[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { index: best, s: p.s, lateral, dist: Math.sqrt(bestD2), sample: p };
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

// What surface is under a point: 'asphalt' | 'dirt' (shortcut) | 'grass'.
export function surfaceAt(x, y, near) {
  if (Math.abs(near.lateral) <= TRACK_WIDTH / 2) return 'asphalt';
  if (distToSegment(x, y, SHORTCUT.ax, SHORTCUT.ay, SHORTCUT.bx, SHORTCUT.by) <= SHORTCUT.width / 2) return 'dirt';
  return 'grass';
}

// Start grid: 8 slots in two staggered columns just behind the line (s = 0).
export function gridSlot(i) {
  const row = Math.floor(i / 2), col = i % 2;
  const s = -70 - row * 95;
  const p = sampleAt(s);
  const off = (col === 0 ? -1 : 1) * TRACK_WIDTH * 0.24;
  return {
    x: p.x + p.nx * off, y: p.y + p.ny * off,
    heading: Math.atan2(p.ty, p.tx), s,
  };
}

// Item-box rows and boost pads, placed by lap fraction so they sit on the
// racing line through the interesting corners.
export const ITEM_ROWS = [0.06, 0.24, 0.42, 0.58, 0.74, 0.9];
export const BOOST_PADS = [0.155, 0.5, 0.83];

export function itemBoxPositions() {
  const out = [];
  for (const frac of ITEM_ROWS) {
    const p = sampleAt(frac * LAP_LENGTH);
    for (const off of [-0.32, 0, 0.32]) {
      out.push({ x: p.x + p.nx * off * TRACK_WIDTH, y: p.y + p.ny * off * TRACK_WIDTH, row: frac });
    }
  }
  return out;
}

export function boostPadPositions() {
  return BOOST_PADS.map((frac) => {
    const p = sampleAt(frac * LAP_LENGTH);
    return { x: p.x, y: p.y, heading: Math.atan2(p.ty, p.tx), s: frac * LAP_LENGTH };
  });
}
