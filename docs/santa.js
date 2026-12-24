// Santa Claus in his red and gold sleigh, pulled by four reindeer, as a 3D
// point cloud drawn in characters, plus the path he flies.
//
// Model space: the team faces +X (direction of travel), +Y is up, the sleigh
// runners sit at y = 0, and -Z is Santa's left (the side he waves from).
// Each point belongs to a part: rigid, Santa's waving arm (turns about the
// shoulder), a reindeer leg (swings about the hip), or a reindeer body (bobs
// with its gallop).

import { G, T, GROUND, giftDrop, GIFT_FALL } from './scene.js';

export const PART = { RIGID: 0, ARM: 1, LEG: 2, DEER: 3 };
const TAU = Math.PI * 2;

class Model {
  constructor() {
    this.f = { x: [], y: [], z: [], nx: [], ny: [], nz: [], r: [], g: [], b: [], ch: [], part: [], px: [], py: [], pz: [], ph: [], bp: [] };
  }
  add(x, y, z, nx, ny, nz, col, ch, part = PART.RIGID, piv = null, ph = 0, bp = 0) {
    const f = this.f, n = Math.hypot(nx, ny, nz) || 1;
    f.x.push(x); f.y.push(y); f.z.push(z);
    f.nx.push(nx / n); f.ny.push(ny / n); f.nz.push(nz / n);
    f.r.push(col[0]); f.g.push(col[1]); f.b.push(col[2]); f.ch.push(ch); f.part.push(part);
    f.px.push(piv ? piv[0] : 0); f.py.push(piv ? piv[1] : 0); f.pz.push(piv ? piv[2] : 0);
    f.ph.push(ph); f.bp.push(bp);
  }
  // An ellipsoid surface (optionally only where keep(ux, uy, uz) is true).
  ellipsoid(c, rad, n, col, ch, opt = {}) {
    for (let i = 0; i < n; i++) {
      const phi = Math.acos(1 - 2 * (i + 0.5) / n), th = Math.PI * (1 + Math.sqrt(5)) * (i + 0.5);
      const ux = Math.cos(th) * Math.sin(phi), uy = Math.cos(phi), uz = Math.sin(th) * Math.sin(phi);
      if (opt.keep && !opt.keep(ux, uy, uz)) continue;
      const cc = opt.colour ? opt.colour(ux, uy, uz) : col;
      this.add(c[0] + ux * rad[0], c[1] + uy * rad[1], c[2] + uz * rad[2], ux / rad[0], uy / rad[1], uz / rad[2],
               cc, opt.glyph ? opt.glyph(ux, uy, uz) : ch, opt.part, opt.piv, opt.ph, opt.bp);
    }
  }
  // A tube from a to b (radius ra at a, rb at b).
  tube(a, b, ra, rb, n, col, ch, opt = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d);
    const ax = d.map(v => v / len);
    const ref = Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let u = [ax[1] * ref[2] - ax[2] * ref[1], ax[2] * ref[0] - ax[0] * ref[2], ax[0] * ref[1] - ax[1] * ref[0]];
    const un = Math.hypot(...u); u = u.map(v => v / un);
    const v = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]];
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, a2 = i * 2.39996, r = ra + (rb - ra) * t;
      const cx = Math.cos(a2), sx = Math.sin(a2);
      const nrm = [u[0] * cx + v[0] * sx, u[1] * cx + v[1] * sx, u[2] * cx + v[2] * sx];
      this.add(a[0] + d[0] * t + nrm[0] * r, a[1] + d[1] * t + nrm[1] * r, a[2] + d[2] * t + nrm[2] * r,
               nrm[0], nrm[1], nrm[2], opt.colour ? opt.colour(t) : col, opt.glyph ? opt.glyph(t) : ch,
               opt.part, opt.piv, opt.ph, opt.bp);
    }
  }
  finish() {
    const f = this.f, out = { n: f.x.length };
    for (const k of Object.keys(f)) out[k] = Float32Array.from(f[k]);
    out.ch = Uint8Array.from(f.ch); out.part = Uint8Array.from(f.part);
    return out;
  }
}

// Glyph for a line drawn in a given direction (as seen side-on).
const lineGlyph = (dx, dy) => {
  const a = (Math.atan2(dy, dx) * 180 / Math.PI + 180) % 180;
  return a < 22 || a >= 158 ? G['-'] : a < 68 ? G['/'] : a < 112 ? G['|'] : G['\\'];
};

const RED = [0.86, 0.08, 0.10], DEEP = [0.62, 0.05, 0.07], GOLD = [1.0, 0.78, 0.3], WHITE = [0.97, 0.97, 0.95],
      SKIN = [1.0, 0.78, 0.64], BLACK = [0.08, 0.07, 0.08], BROWN = [0.52, 0.32, 0.17], DARK = [0.28, 0.17, 0.09],
      TAN = [0.78, 0.64, 0.42], SACK = [0.50, 0.28, 0.14];

export function buildSanta() {
  const M = new Model();
  // --- the sleigh -----------------------------------------------------------
  const x0 = -0.16, x1 = 0.10, zw = 0.085;
  for (let i = 0; i < 2600; i++) {                     // sides, with a gold rim
    const x = x0 + (x1 - x0) * Math.random(), top = 0.14 - 0.04 * (x - x0) / (x1 - x0);
    const y = 0.035 + (top - 0.035) * Math.random(), side = i % 2 ? 1 : -1;
    const rim = top - y < 0.014 || y - 0.035 < 0.008;
    M.add(x, y, side * zw, 0, 0, side, rim ? GOLD : RED, rim ? G['='] : G['#']);
  }
  for (let i = 0; i < 900; i++) {                      // back and bottom
    const z = (Math.random() * 2 - 1) * zw;
    if (i % 2) M.add(x0, 0.035 + Math.random() * 0.105, z, -1, 0, 0, RED, G['#']);
    else M.add(x0 + (x1 - x0) * Math.random(), 0.035, z, 0, -1, 0, DEEP, G['#']);
  }
  for (let i = 0; i < 1300; i++) {                     // the scrolled front
    const a = -Math.PI / 2 + Math.random() * Math.PI * 1.25, z = (Math.random() * 2 - 1) * zw;
    const r = 0.045, cx = x1 + 0.01, cy = 0.08;
    const edge = Math.abs(Math.abs(z) - zw) < 0.012;
    M.add(cx + r * Math.cos(a), cy + r * Math.sin(a), z, Math.cos(a), Math.sin(a), 0, edge ? GOLD : RED, edge ? G['@'] : G['#']);
  }
  for (const side of [-1, 1]) {                        // gold runners with curled tips
    for (let i = 0; i < 260; i++) {
      const t = i / 260;
      let x, y;
      if (t < 0.75) { x = -0.19 + 0.38 * t / 0.75; y = 0.0; }
      else { const a = -Math.PI / 2 + (t - 0.75) / 0.25 * Math.PI * 1.3; x = 0.19 + 0.04 * Math.cos(a); y = 0.04 + 0.04 * Math.sin(a); }
      M.add(x, y, side * 0.07, 0, 1, 0, GOLD, G['=']);
    }
    for (const sx of [-0.12, 0.04]) M.tube([sx, 0, side * 0.07], [sx, 0.035, side * 0.07], 0.004, 0.004, 20, GOLD, G['|']);
  }
  // --- Santa ----------------------------------------------------------------
  M.ellipsoid([-0.05, 0.17, 0], [0.055, 0.07, 0.06], 1400, RED, G['#'], {
    colour: (ux, uy) => (uy < -0.78 ? WHITE : RED),
    glyph: (ux, uy) => (uy < -0.78 ? G['%'] : G['#']),
  });
  M.ellipsoid([-0.05, 0.155, 0], [0.058, 0.011, 0.063], 260, BLACK, G['=']);           // belt
  M.ellipsoid([0.006, 0.155, 0], [0.006, 0.01, 0.014], 40, GOLD, G['#']);              // buckle
  M.ellipsoid([-0.04, 0.262, 0], [0.032, 0.032, 0.032], 600, SKIN, G['o']);           // head
  M.ellipsoid([-0.02, 0.23, 0], [0.03, 0.042, 0.036], 700, WHITE, G['%'], {           // beard
    keep: (ux, uy) => ux > -0.2 });
  M.ellipsoid([-0.012, 0.256, 0], [0.012, 0.007, 0.024], 80, WHITE, G['~']);          // moustache
  M.add(-0.009, 0.268, -0.011, 1, 0, 0, BLACK, G['.']); M.add(-0.009, 0.268, 0.011, 1, 0, 0, BLACK, G['.']);
  M.add(-0.006, 0.26, 0, 1, 0, 0, [1, 0.55, 0.5], G['o']);                              // nose
  M.tube([-0.045, 0.284, 0], [-0.1, 0.36, 0.0], 0.035, 0.004, 700, RED, G['#']);       // hat
  M.ellipsoid([-0.045, 0.284, 0], [0.038, 0.011, 0.038], 260, WHITE, G['%']);          // fur band
  M.ellipsoid([-0.1, 0.362, 0], [0.013, 0.013, 0.013], 90, WHITE, G['@']);             // pompom
  // The waving arm (his left, toward -Z), built pointing up from the shoulder.
  const sh = [-0.05, 0.215, -0.058];
  const armOpt = { part: PART.ARM, piv: sh };
  M.tube(sh, [sh[0], sh[1] + 0.075, sh[2]], 0.016, 0.014, 260, RED, G['#'], armOpt);
  M.tube([sh[0], sh[1] + 0.07, sh[2]], [sh[0], sh[1] + 0.082, sh[2]], 0.017, 0.017, 60, WHITE, G['%'], armOpt);
  M.ellipsoid([sh[0], sh[1] + 0.097, sh[2]], [0.015, 0.017, 0.012], 90, WHITE, G['@'], armOpt);
  // The other arm holds the reins.
  M.tube([-0.05, 0.215, 0.058], [0.03, 0.175, 0.05], 0.016, 0.013, 240, RED, G['#']);
  M.ellipsoid([0.038, 0.172, 0.05], [0.014, 0.013, 0.013], 60, WHITE, G['@']);
  // The sack of presents behind him.
  M.ellipsoid([-0.13, 0.175, 0.012], [0.045, 0.06, 0.05], 900, SACK, G['%']);
  [[-0.14, 0.24, -0.01, [0.2, 0.5, 0.95]], [-0.12, 0.245, 0.03, [0.95, 0.45, 0.68]], [-0.15, 0.235, 0.035, GOLD]].forEach(([x, y, z, c]) => {
    for (let i = 0; i < 70; i++) {
      const f = i % 3, u = Math.random() - 0.5, v = Math.random() - 0.5, s = 0.022;
      if (f === 0) M.add(x + u * s, y + s / 2, z + v * s, 0, 1, 0, c, G['#']);
      else if (f === 1) M.add(x + s / 2, y + u * s, z + v * s, 1, 0, 0, c, G['#']);
      else M.add(x + u * s, y + v * s, z - s / 2, 0, 0, -1, c, G['#']);
    }
  });
  // --- the reindeer ----------------------------------------------------------
  const deer = [[0.33, -0.058], [0.33, 0.058], [0.55, -0.058], [0.55, 0.058]];
  deer.forEach(([bx, bz], d) => {
    const bob = d * 1.3;
    const o = { part: PART.DEER, bp: bob };
    M.ellipsoid([bx, 0.125, bz], [0.06, 0.03, 0.026], 700, BROWN, G['#'], {
      ...o, colour: (ux, uy) => (uy < -0.4 ? TAN : BROWN) });
    M.tube([bx + 0.042, 0.13, bz], [bx + 0.068, 0.178, bz], 0.014, 0.01, 160, BROWN, G['#'], o);     // neck
    M.ellipsoid([bx + 0.08, 0.186, bz], [0.024, 0.014, 0.012], 200, BROWN, G['#'], o);                // head
    M.ellipsoid([bx + 0.1, 0.183, bz], [0.007, 0.006, 0.006], 20, BLACK, G['o'], o);                 // nose
    M.ellipsoid([bx - 0.062, 0.135, bz], [0.01, 0.009, 0.009], 30, WHITE, G['%'], o);               // tail
    M.ellipsoid([bx + 0.035, 0.145, bz], [0.016, 0.022, 0.03], 120, GOLD, G['o'], {                    // collar + bells
      ...o, keep: (ux, uy, uz) => Math.abs(uy) < 0.35 });
    for (const side of [-1, 1]) {                       // antlers
      const base = [bx + 0.074, 0.198, bz + side * 0.007];
      const tip = [bx + 0.05, 0.25, bz + side * 0.03];
      M.tube(base, tip, 0.003, 0.002, 60, TAN, lineGlyph(tip[0] - base[0], tip[1] - base[1]), o);
      for (const [t, dx, dy] of [[0.45, 0.022, 0.018], [0.75, 0.018, 0.02]]) {
        const p = [base[0] + (tip[0] - base[0]) * t, base[1] + (tip[1] - base[1]) * t, base[2] + (tip[2] - base[2]) * t];
        M.tube(p, [p[0] + dx, p[1] + dy, p[2] + side * 0.004], 0.002, 0.0015, 20, TAN, lineGlyph(dx, dy), o);
      }
    }
    // Four legs; they swing about the hips in a gallop.
    [[0.035, 0], [0.035, 0.5], [-0.035, Math.PI], [-0.035, Math.PI + 0.5]].forEach(([dx, ph], j) => {
      const hip = [bx + dx, 0.11, bz + (j % 2 ? 0.012 : -0.012)];
      const leg = { part: PART.LEG, piv: hip, ph: ph + d * 0.7, bp: bob };
      M.tube(hip, [hip[0], hip[1] - 0.07, hip[2]], 0.007, 0.005, 70, DARK, G['|'], leg);
      M.ellipsoid([hip[0], hip[1] - 0.074, hip[2]], [0.006, 0.005, 0.005], 14, BLACK, G['o'], leg);
    });
  });
  // Harness: gold traces from the sleigh to the team, reins to Santa's hand.
  for (const side of [-1, 1]) {
    const a = [0.15, 0.085, side * 0.07], b = [0.36, 0.14, side * 0.058], c = [0.58, 0.14, side * 0.058];
    M.tube(a, b, 0.003, 0.003, 90, GOLD, G['-']);
    M.tube([0.3, 0.13, side * 0.058], c, 0.003, 0.003, 70, GOLD, G['-']);
    M.tube([0.038, 0.172, 0.05], [0.41, 0.18, side * 0.058], 0.0025, 0.0025, 110, DARK, G['-']);
  }
  return M.finish();
}

// ---------------------------------------------------------------------------
// The flight. Positions are in view space around the tree's axis (the
// camera's slow turn does not carry Santa with it): -Z is toward the viewer.
const RO = 1.62;              // lap radius
const YO = 0.42;              // lap height
const final = T.orbit + T.lap * 2;

function bez(p0, p1, p2, t) {
  const u = 1 - t;
  return [0, 1, 2].map(i => u * u * p0[i] + 2 * u * t * p1[i] + t * t * p2[i]);
}

function rawPos(t) {
  if (t < T.orbit) {                                    // entering from the left, in front
    const q = (t - T.santaIn) / (T.orbit - T.santaIn);
    const e = q * q * (3 - 2 * q);
    return [-4.2 + 4.2 * q, 1.25 + (YO - 1.25) * e, -RO];
  }
  if (t < T.exit) {
    const phi = -Math.PI / 2 + TAU * (t - T.orbit) / T.lap;
    let r = RO, y = YO + 0.07 * Math.sin(phi * 2);
    if (t > final) {                                    // the last lap climbs over the top
      const q = Math.min(1, (t - final) / (T.lap * 0.9));
      const e = q * q * (3 - 2 * q);
      r = RO + (0.34 - RO) * e;
      y = YO + (1.2 - YO) * e;
    }
    return [r * Math.cos(phi), y, r * Math.sin(phi)];
  }
  if (t >= FLYBY_FROM) {
    // Encore flybys: every 20 s Santa crosses the sky slowly behind the tree,
    // alternating direction, at a slightly different height each time.
    const n = Math.floor((t - FLYBY_FROM) / FLYBY_EVERY), q = (t - FLYBY_FROM - n * FLYBY_EVERY) / FLYBY_TIME;
    const dir = n % 2 ? -1 : 1, x = dir * (-4.6 + 9.2 * Math.min(1, Math.max(0, q)));
    const y = 0.95 + 0.18 * Math.sin(n * 2.1) + 0.06 * Math.sin(q * Math.PI * 2);
    return [x, y, 1.9 + 0.3 * Math.sin(n * 1.3) - 0.35 * Math.sin(q * Math.PI)];
  }
  // Away into the distant night sky.
  const p0 = rawPos(T.exit - 1e-4), p0b = rawPos(T.exit - 0.05);
  const dir = [(p0[0] - p0b[0]) / 0.05, (p0[1] - p0b[1]) / 0.05, (p0[2] - p0b[2]) / 0.05];
  const q = Math.min(1, (t - T.exit) / 4.5);
  return bez(p0, [p0[0] + dir[0] * 0.9, p0[1] + dir[1] * 0.9 + 0.5, p0[2] + dir[2] * 0.9], [2.8, 2.9, 9.0], q);
}

const FLYBY_FROM = T.exit + 4.6 + 12;   // the first encore, about 20 s after he left
const FLYBY_EVERY = 20, FLYBY_TIME = 11;
export const santaActive = t => (t > T.santaIn && t < T.exit + 4.6) ||
  (t >= FLYBY_FROM && (t - FLYBY_FROM) % FLYBY_EVERY < FLYBY_TIME);

// Where the sleigh is, which way it faces, and how it leans into the turn.
export function santaPose(t) {
  const p = rawPos(t), q = rawPos(t + 0.03);
  const f = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  const h = Math.hypot(f[0], f[2]) || 1e-6;
  const yaw = Math.atan2(-f[2], f[0]);
  const pitch = Math.atan2(f[1], h) * 0.7;
  const inLap = t > T.orbit && t < T.exit;
  const bank = inLap ? 0.28 : 0;
  return { x: p[0], y: p[1] + 0.022 * Math.sin(2.1 * t), z: p[2], yaw, pitch, bank, fx: f[0] / h, fz: f[2] / h };
}

// Where present k starts its fall (view space, the moment it is dropped).
export function dropPoint(k) {
  const td = giftDrop(k), p = santaPose(td);
  return [p.x - p.fx * 0.14, p.y + 0.02, p.z - p.fz * 0.14];
}
export { GIFT_FALL };
