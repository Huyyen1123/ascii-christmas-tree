// Procedural 3D scene: every element is a cloud of sampled points, each with
// a position, a surface normal (for lighting), a colour, the character used to
// draw it, and the data the opening animation needs (when it appears, what it
// grows out of, and where it flies in from).
//
// World space: the tree stands on the Y axis, ground at y = -0.93, star near
// y = 1.1. The camera looks along +Z, so the front of the scene is -Z.

export const GLYPHS = " .:+x*#@o%-|/\\'O=~^()";
export const G = Object.fromEntries([...GLYPHS].map((c, i) => [c, i]));

// How each point is drawn.
export const K = {
  FOLIAGE: 0,   // lit needles; glyph follows brightness
  LIT: 1,       // lit surface with its own glyph (trunk)
  ORNAMENT: 2,  // lit glossy sphere with a specular glint
  LIGHT: 3,     // emissive twinkle light
  STAR: 4,      // emissive, always faces the viewer
  GARLAND: 5,   // emissive gold rope that slowly lights up
  GROUND: 6,    // lit snow that also catches reflections
  GIFT: 7,      // lit present: box, ribbon, bow
  BRANCH: 8,    // woody branch spine; grows tip-first
  TRUNK: 9,     // the trunk; climbs from the seed and thickens
};

export const GROUND = -0.93;
export const STAR_Y = 1.13;

// The opening, in seconds from the start.
export const T = {
  seedFrom: 0.9, seedLand: 2.0,    // a seed falls onto the snow
  sprout: 2.3,                     // a shoot breaks through
  trunkFrom: 2.6, trunkTo: 10.8,   // the trunk climbs to full height
  mature: 13.4,                    // every branch has finished growing
  garlandFrom: 13.4, garlandTo: 15.6,
  lightsFrom: 13.8, lightsTo: 15.8,
  ornamentsFrom: 14.8, ornamentsTo: 16.4,
  santaIn: 13.6,                   // Santa's sleigh enters from the left
  orbit: 15.8,                     // ...and starts circling the tree
  lap: 5.6,                        // seconds per lap
  // Two laps dropping presents, a final lap bringing the star; the star is
  // set on the top as the final lap ends, then Santa flies off.
  starRelease: 15.8 + 5.6 * 2 + 5.6 * 0.86,
  star: 15.8 + 5.6 * 2 + 5.6 * 0.86 + 1.0,
  exit: 15.8 + 5.6 * 3,
  heading: 15.8 + 5.6 * 3 + 1.0,   // MERRY CHRISTMAS, letter by letter
};
export const GIFT_FALL = 1.6;      // seconds a present takes to float down
export const giftDrop = k => T.orbit + 0.5 + k * 1.05;   // when Santa drops present k


// Height of the trunk above the ground at time t: a gentle start, steady
// climb, and a slow finish, like a time-lapse of a growing tree.
export const TRUNK_H = 0.98 - GROUND;
export function trunkHeight(t) {
  const x = Math.min(1, Math.max(0, (t - T.trunkFrom) / (T.trunkTo - T.trunkFrom)));
  return TRUNK_H * (x * x * (3 - 2 * x) * 0.75 + x * 0.25);
}
function timeTrunkReaches(h) {
  let lo = T.trunkFrom, hi = T.trunkTo;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (trunkHeight(m) < h) lo = m; else hi = m; }
  return hi;
}

// ---------------------------------------------------------------------------
function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  next.normal = () => {
    const u = Math.max(next(), 1e-9), v = next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  next.pick = (arr, weights) => {
    if (!weights) return arr[Math.floor(next() * arr.length)];
    let x = next() * weights.reduce((s, w) => s + w, 0);
    for (let i = 0; i < arr.length; i++) { x -= weights[i]; if (x <= 0) return arr[i]; }
    return arr[arr.length - 1];
  };
  return next;
}

const TAU = Math.PI * 2;
const FIELDS = ['x', 'y', 'z', 'nx', 'ny', 'nz', 'r', 'g', 'b', 'rise', 'dur',
                'px', 'py', 'pz', 'sx', 'sy', 'sz', 'tw', 'tph',
                'u', 's', 'bid', 'dyd'];   // growth: along the branch, along the side shoot, branch, droop

class Builder {
  constructor() { for (const f of FIELDS) this[f] = []; this.ch = []; this.kind = []; }
  add(p) {
    const n = Math.hypot(p.nx, p.ny, p.nz) || 1;
    this.x.push(p.x); this.y.push(p.y); this.z.push(p.z);
    this.nx.push(p.nx / n); this.ny.push(p.ny / n); this.nz.push(p.nz / n);
    this.r.push(p.r); this.g.push(p.g); this.b.push(p.b);
    this.rise.push(p.rise); this.dur.push(p.dur);
    this.px.push(p.px ?? p.x); this.py.push(p.py ?? p.y); this.pz.push(p.pz ?? p.z);
    this.sx.push(p.sx ?? 0); this.sy.push(p.sy ?? 0); this.sz.push(p.sz ?? 0);
    this.tw.push(p.tw ?? 0); this.tph.push(p.tph ?? 0);
    this.u.push(p.u ?? 0); this.s.push(p.s ?? 0); this.bid.push(p.bid ?? -1); this.dyd.push(p.dyd ?? 0);
    this.ch.push(p.ch); this.kind.push(p.kind);
  }
  get length() { return this.x.length; }
  finish() {
    const out = { n: this.length };
    for (const f of FIELDS) out[f] = Float32Array.from(this[f]);
    out.ch = Uint8Array.from(this.ch);
    out.kind = Uint8Array.from(this.kind);
    return out;
  }
}

// ---------------------------------------------------------------------------
// The tree: whorls of drooping branch sprays climbing the trunk.
const Y_LOW = -0.52, Y_TOP = 0.98, BASE_R = 1.02, WHORLS = 36;
const reach = hn => BASE_R * (1 - hn) + 0.03;

function foliage(B, R, density, branches) {
  // Each branch sprouts when the growing trunk passes its height, then
  // extends tip-first over its own lifetime: a bare twig that curves and
  // droops as it lengthens, putting out side shoots that grow their own
  // tufts of needles. Lower branches sprout first and grow longest.
  const tips = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let w = 0; w < WHORLS; w++) {
    const hn = w / (WHORLS - 1);
    const y0 = Y_LOW + (Y_TOP - 0.05 - Y_LOW) * hn;
    const nb = 10 + Math.floor(9 * (1 - hn));
    const off = w * golden + R.range(0, 0.4);
    const whorlLen = R.range(0.93, 1.06);
    const tier = (hn * 7) % 1;                    // seven visible layers
    for (let b = 0; b < nb; b++) {
      const th = off + TAU * b / nb + R.normal() * 0.1;
      const L = reach(hn) * (1.1 - 0.32 * tier) * whorlLen * R.range(0.86, 1.08);
      const yb = y0 + R.normal() * 0.01;
      const drop = 0.27 + 0.08 * (1 - hn);
      const bid = branches.length;
      const emerge = timeTrunkReaches(yb - GROUND) + 0.1 + R() * 0.25;
      const grow = 1.9 + 3.3 * (1 - hn) * R.range(0.85, 1.1);
      branches.push({ emerge, grow, phase: R() * TAU, len: L });
      const c = Math.cos(th), s = Math.sin(th);
      const curl = R.normal() * 0.25;               // a little sideways curve
      const spine = u => {
        const r = L * u, bend = curl * L * u * u;
        return [r * c - bend * s, yb + L * (0.10 * u - drop * u * u), r * s + bend * c];
      };
      // The woody spine, drawn under the needles: it shows while young.
      const ns = Math.floor(30 + L * 150);
      for (let i = 0; i < ns; i++) {
        const u = i / ns, [x, y, z] = spine(u), k = R.range(0.8, 1);
        B.add({ x, y, z, nx: 0, ny: 1, nz: 0, r: 0.30 * k, g: 0.22 * k, b: 0.12 * k,
          ch: G['-'], kind: K.BRANCH, rise: 0, dur: 1, px: x, py: y, pz: z,
          u, s: 0, bid, dyd: L * drop * u * u });
      }
      // Side shoots in alternating pairs, each with needle tufts.
      const M = Math.round(5 + L * 22);
      const needles = Math.floor(density * L * L) + 30;
      for (let k = 0; k < M; k++) {
        const uk = Math.min(0.97, (k + 0.5) / M * 0.94 + R.normal() * 0.015);
        const [ax, ay, az] = spine(uk);
        const side = k % 2 ? 1 : -1;
        const len = L * 0.42 * Math.sin(Math.PI * (0.12 + 0.88 * uk)) * R.range(0.8, 1.2);
        // shoot direction: forward along the branch and out to one side
        const fx = c, fz = s, sx = -s * side, sz = c * side;
        const dx = fx * 0.5 + sx * 0.86, dz = fz * 0.5 + sz * 0.86;
        const per = Math.max(4, Math.round(needles / M * R.range(0.8, 1.2)));
        for (let q = 0; q < per; q++) {
          const sp = Math.pow(R(), 0.75);
          const tuft = 0.011 * (0.4 + sp);
          const x = ax + dx * len * sp + R.normal() * tuft;
          const z = az + dz * len * sp + R.normal() * tuft;
          const y = ay - 0.24 * len * sp * sp - 0.1 * len * sp + R.normal() * tuft * 0.8;
          const g = R();
          const t = 0.22 + 0.78 * Math.pow(uk, 1.2) * (0.5 + 0.5 * sp) * g;
          const shadow = 1 - 0.25 * sp;
          let cr = (0.04 + 0.42 * t) * shadow, cg = (0.26 + 0.62 * t) * shadow, cb = (0.12 + 0.24 * t) * shadow;
          if (uk > 0.8 && sp > 0.7 && R() < 0.04) { cr = 0.86; cg = 0.92; cb = 0.98; }   // frost
          B.add({ x, y, z, nx: c * 0.6 + R.normal() * 0.4, ny: 0.8 + R.normal() * 0.4, nz: s * 0.6 + R.normal() * 0.4,
            r: cr, g: cg, b: cb, ch: G['*'], kind: K.FOLIAGE, rise: 0, dur: 1,
            px: ax, py: ay, pz: az, u: uk, s: sp, bid, dyd: L * drop * uk * uk });
          if (uk > 0.6 && sp > 0.55) tips.push(B.length - 1);
        }
      }
    }
  }
  return tips;
}

function envelope(B, from, to) {
  // Outer radius of the foliage by height, measured from the needles.
  const bins = 60, ys = [], rs = [];
  let lo = Infinity, hi = -Infinity;
  for (let i = from; i < to; i++) { lo = Math.min(lo, B.y[i]); hi = Math.max(hi, B.y[i]); }
  const buckets = Array.from({ length: bins }, () => []);
  for (let i = from; i < to; i += 3) {
    const k = Math.min(bins - 1, Math.floor((B.y[i] - lo) / (hi - lo) * bins));
    buckets[k].push(Math.hypot(B.x[i], B.z[i]));
  }
  buckets.forEach((b, k) => {
    if (b.length < 20) return;
    b.sort((p, q) => p - q);
    ys.push(lo + (k + 0.5) / bins * (hi - lo));
    rs.push(b[Math.floor(b.length * 0.9)]);
  });
  return y => {
    if (y <= ys[0]) return rs[0];
    for (let i = 1; i < ys.length; i++) if (y < ys[i]) {
      const f = (y - ys[i - 1]) / (ys[i] - ys[i - 1]);
      return rs[i - 1] + f * (rs[i] - rs[i - 1]);
    }
    return rs[rs.length - 1];
  };
}

function trunk(B, R) {
  // The whole trunk, from the soil to the leader at the tip; it tapers.
  for (let i = 0; i < 5200; i++) {
    const th = R() * TAU, y = R.range(GROUND - 0.01, Y_TOP), hr = (y - GROUND) / TRUNK_H;
    const r = 0.072 * (1 - 0.85 * hr) + 0.004;
    const k = R.range(0.75, 1);
    B.add({ x: r * Math.cos(th), y, z: r * Math.sin(th), nx: Math.cos(th), ny: 0, nz: Math.sin(th),
      r: 0.36 * k, g: 0.22 * k, b: 0.12 * k, ch: G['|'], kind: K.TRUNK, rise: 0, dur: 1 });
  }
}

function ground(B, R) {
  // A wide snowy plane: denser near the tree, a soft mound round the trunk.
  for (let i = 0; i < 6000; i++) {
    const r = 1.6 * Math.pow(R(), 0.9), th = R() * TAU;
    const q = Math.min(1, r / 1.25);
    const y = GROUND + 0.06 * Math.max(0, 1 - q * q) + R.normal() * 0.004;
    const k = R.range(0.45, 1) * (1 - 0.6 * Math.pow(r / 1.6, 1.5));   // fades into the night
    B.add({ x: r * Math.cos(th), y, z: r * Math.sin(th), nx: Math.cos(th) * 0.25 * (1 - q), ny: 1, nz: Math.sin(th) * 0.25 * (1 - q),
      r: 0.78 * k, g: 0.85 * k, b: 1.0 * k, ch: R.pick([G['.'], G[':'], G['.'], G["'"]]), kind: K.GROUND,
      rise: -1, dur: 0.5, tw: R() < 0.04 ? 1 : 0, tph: R() * TAU });
  }
}

function garland(B, R, env) {
  // One glowing gold rope spiralling up the tree.
  const n = 12000, turns = 5.2, y0 = -0.40, y1 = 0.84;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const th = 0.6 + TAU * turns * u;
    const y = y0 + (y1 - y0) * u - 0.035 * Math.abs(Math.sin(th * 3));   // a little sag
    const rr = env(y) * 0.97 + 0.03;
    const a = R() * TAU, tube = 0.016;
    const ox = Math.cos(a) * tube, oy = Math.sin(a) * tube;
    B.add({ x: (rr + ox) * Math.cos(th), y: y + oy, z: (rr + ox) * Math.sin(th),
      nx: Math.cos(th), ny: 0.3, nz: Math.sin(th),
      r: 1.0, g: 0.78, b: 0.30, ch: R.pick([G['*'], G['o'], G['#'], G['+']], [0.4, 0.3, 0.15, 0.15]),
      kind: K.GARLAND, rise: T.garlandFrom + (T.garlandTo - T.garlandFrom - 0.6) * u, dur: 0.6,
      tph: u, tw: R() });
  }
}

const ORN_COLOURS = [[0.88, 0.10, 0.15], [1.0, 0.76, 0.26], [1.0, 0.46, 0.68], [0.58, 0.84, 1.0]];

function sphere(n) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const phi = Math.acos(1 - 2 * (i + 0.5) / n), th = Math.PI * (1 + Math.sqrt(5)) * (i + 0.5);
    pts.push([Math.cos(th) * Math.sin(phi), Math.cos(phi), Math.sin(th) * Math.sin(phi)]);
  }
  return pts;
}

function ornaments(B, R, tips) {
  const unit = sphere(170), placed = [];
  const order = tips.slice();
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (const i of order) {
    if (placed.length >= 80) break;
    const p = [B.x[i], B.y[i], B.z[i]];
    if (p[1] > Y_TOP - 0.14 || p[1] < Y_LOW - 0.12) continue;
    if (placed.some(q => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 0.13)) continue;
    placed.push(p);
  }
  placed.forEach((p, k) => {
    const hn = Math.min(1, Math.max(0, (p[1] - Y_LOW) / (Y_TOP - Y_LOW)));
    const rad = 0.047 - 0.016 * hn;
    const rl = Math.hypot(p[0], p[2]) || 1;
    const cx = p[0] + p[0] / rl * rad * 0.4, cy = p[1] - rad, cz = p[2] + p[2] / rl * rad * 0.4;
    const [cr, cg, cb] = ORN_COLOURS[k % ORN_COLOURS.length];
    const rise = T.ornamentsFrom + (T.ornamentsTo - T.ornamentsFrom - 0.5) * hn + R() * 0.3;
    for (const [ux, uy, uz] of unit) {
      B.add({ x: cx + ux * rad, y: cy + uy * rad, z: cz + uz * rad, nx: ux, ny: uy, nz: uz,
        r: cr, g: cg, b: cb, ch: G['o'], kind: K.ORNAMENT, rise, dur: 0.5, px: cx, py: cy, pz: cz });
    }
    for (let j = 0; j < 10; j++) {                    // gold cap
      B.add({ x: cx + R.normal() * rad * 0.15, y: cy + rad * 1.05, z: cz + R.normal() * rad * 0.15,
        nx: 0, ny: 1, nz: 0, r: 1, g: 0.82, b: 0.4, ch: G['+'], kind: K.LIT, rise, dur: 0.5, px: cx, py: cy, pz: cz });
    }
  });
}

function lights(B, R, tips) {
  const warm = [[1.0, 0.88, 0.52], [1.0, 0.96, 0.82], [1.0, 0.74, 0.30], [1.0, 0.62, 0.70]];
  for (let k = 0; k < 620; k++) {
    const i = tips[Math.floor(R() * tips.length)];
    const rl = Math.hypot(B.x[i], B.z[i]) || 1;
    const x = B.x[i] + B.x[i] / rl * 0.012, z = B.z[i] + B.z[i] / rl * 0.012, y = B.y[i] + 0.004;
    const hn = Math.min(1, Math.max(0, (y - Y_LOW) / (Y_TOP - Y_LOW)));
    const [r, g, b] = R.pick(warm, [0.4, 0.3, 0.2, 0.1]);
    B.add({ x, y, z, nx: x, ny: 0, nz: z, r, g, b, ch: G['*'], kind: K.LIGHT,
      rise: T.lightsFrom + (T.lightsTo - T.lightsFrom - 0.3) * ((hn * 4 + ((Math.atan2(z, x) / TAU + 1) % 1)) / 5), dur: 0.3,
      tw: R.range(0.6, 2.2), tph: R() * TAU });
  }
}

function star(B, R) {
  // A filled five-point gold star with fine rays between its points and a
  // bright heart. Drawn in the plane facing the viewer.
  const add = (qx, qy, bright, glyph) => {
    const d = Math.hypot(qx, qy);
    const heart = Math.max(0, 1 - d / 0.05);
    B.add({ x: qx, y: STAR_Y + qy, z: R.normal() * 0.003, nx: 0, ny: 0, nz: -1,
      r: bright, g: (0.74 + 0.23 * heart) * bright, b: (0.2 + 0.62 * heart) * bright, ch: glyph, kind: K.STAR,
      rise: T.starRelease - 5.6 * 0.86, dur: 0.6, px: 0, py: STAR_Y, pz: 0,
      tw: R.range(1.5, 4), tph: R() * TAU });
  };
  const ro = 0.165, ri = 0.066, vx = [], vy = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * TAU / 10, r = i % 2 ? ri : ro;
    vx.push(r * Math.cos(a)); vy.push(r * Math.sin(a));
  }
  for (let i = 0; i < 10; i++) {                       // fan of triangles
    const j = (i + 1) % 10;
    for (let k = 0; k < 800; k++) {
      let a = R(), b = R();
      if (a + b > 1) { a = 1 - a; b = 1 - b; }
      const qx = a * vx[i] + b * vx[j], qy = a * vy[i] + b * vy[j];
      const d = Math.hypot(qx, qy) / ro;
      add(qx, qy, 1.3 - 0.35 * d, d < 0.28 ? G['@'] : d < 0.6 ? G['#'] : G['*']);
    }
  }
  for (let i = 0; i < 10; i++) {                       // fine rays between the points
    const a = Math.PI / 2 + TAU / 10 * i + TAU / 20, len = i % 2 ? 0.2 : 0.27;
    for (let k = 0; k < 90; k++) {
      const t = 0.35 + 0.65 * Math.pow(R(), 0.8);
      add(Math.cos(a) * len * t, Math.sin(a) * len * t, 1.05 - 0.6 * t, t < 0.6 ? G['+'] : G['.']);
    }
  }
}

const RED = [0.80, 0.08, 0.12], GOLD = [0.98, 0.76, 0.28], IVORY = [0.94, 0.92, 0.86],
      ICE = [0.55, 0.78, 0.98], PINK = [0.96, 0.50, 0.68], PINE = [0.10, 0.45, 0.24], SILVER = [0.86, 0.9, 0.96];
const GIFTS = [
  // angle round the tree (0 = front at the start), distance, w, h, d, box, ribbon, turn
  [0.0, 1.16, 0.22, 0.22, 0.19, RED, GOLD, 0.0],
  [0.6, 1.2, 0.16, 0.14, 0.16, IVORY, RED, 0.4],
  [-0.55, 1.2, 0.15, 0.12, 0.15, ICE, SILVER, -0.3],
  [1.2, 1.15, 0.13, 0.11, 0.13, PINK, GOLD, 0.9],
  [-1.15, 1.15, 0.16, 0.17, 0.15, PINE, GOLD, -0.7],
  [1.95, 1.15, 0.17, 0.13, 0.16, GOLD, RED, 0.2],
  [-1.95, 1.18, 0.15, 0.16, 0.15, RED, GOLD, 0.6],
  [2.6, 1.18, 0.18, 0.14, 0.17, ICE, SILVER, -0.2],
  [-2.6, 1.15, 0.13, 0.10, 0.13, PINK, GOLD, 1.1],
  [3.14, 1.14, 0.17, 0.18, 0.16, IVORY, RED, 0.3],
];

function gifts(B, R) {
  GIFTS.forEach(([ang, dist, w, h, d, box, rib, turn], k) => {
    const a = ang - Math.PI / 2;
    const bx = dist * Math.cos(a), bz = dist * Math.sin(a), by = GROUND + 0.03;
    const rot = turn + a, c = Math.cos(rot), s = Math.sin(rot);
    const place = (lx, ly, lz, nx, ny, nz, col, ch) => {
      const rise = giftDrop(k);
      const kk = R.range(0.86, 1);
      B.add({ x: bx + lx * c + lz * s, y: by + ly, z: bz - lx * s + lz * c,
        nx: nx * c + nz * s, ny, nz: -nx * s + nz * c,
        r: col[0] * kk, g: col[1] * kk, b: col[2] * kk, ch, kind: K.GIFT, rise, dur: 0.25,
        px: bx, py: by, pz: bz, bid: k });
    };
    const n = Math.floor(12000 * (w * h + h * d + w * d)) + 200;
    for (let i = 0; i < n; i++) {
      const f = Math.floor(R() * 5), u = R() - 0.5, v = R() - 0.5;
      let lx, ly, lz, nx = 0, ny = 0, nz = 0;
      if (f === 0) { lx = u * w; ly = h; lz = v * d; ny = 1; }
      else if (f < 3) { const sx = f === 1 ? 1 : -1; lx = sx * w / 2; ly = (v + 0.5) * h; lz = u * d; nx = sx; }
      else { const sz = f === 3 ? 1 : -1; lx = u * w; ly = (v + 0.5) * h; lz = sz * d / 2; nz = sz; }
      const onRib = Math.abs(lx) < 0.08 * w || Math.abs(lz) < 0.08 * d;
      place(lx, ly, lz, nx, ny, nz, onRib ? rib : box, onRib ? (f === 0 ? G['+'] : G['|']) : G['#']);
    }
    // Bow: two upright loops round a knot.
    const sc = Math.min(1, w / 0.2), lw = 0.05 * sc + 0.012, lh = 0.035 * sc + 0.01;
    for (let i = 0; i < 640; i++) {
      const t = R() * TAU, side = i % 2 ? 1 : -1;
      place(side * (lw + lw * Math.cos(t)) * 0.9, h + lh * (1 + Math.sin(t)), R.normal() * 0.004, 0, 0.3, -1, rib, G['o']);
    }
    for (let i = 0; i < 40; i++) place(R.normal() * 0.008, h + 0.012, R.normal() * 0.008, 0, 1, -0.3, rib, G['@']);
  });
}

export function buildScene({ seed = 7, density = 1800 } = {}) {
  const R = rng(seed);
  const B = new Builder();
  const branches = [];
  const tips = foliage(B, R, density, branches);
  const folEnd = B.length;
  const env = envelope(B, 0, folEnd);
  trunk(B, R);
  ground(B, R);
  garland(B, R, env);
  ornaments(B, R, tips);
  lights(B, R, tips);
  star(B, R);
  gifts(B, R);
  const scene = B.finish();
  scene.folEnd = folEnd;
  scene.bEmerge = Float32Array.from(branches, b => b.emerge);
  scene.bGrow = Float32Array.from(branches, b => b.grow);
  scene.bPhase = Float32Array.from(branches, b => b.phase);
  scene.bLen = Float32Array.from(branches, b => b.len);
  return scene;
}

// The heading font: 7 rows of block letters, drawn with real characters.
export const FONT = {
  M: ['##   ##', '### ###', '#######', '## # ##', '##   ##', '##   ##', '##   ##'],
  E: ['#######', '##     ', '##     ', '###### ', '##     ', '##     ', '#######'],
  R: ['###### ', '##   ##', '##   ##', '###### ', '## ##  ', '##  ## ', '##   ##'],
  Y: ['##   ##', ' ## ## ', '  ###  ', '  ###  ', '  ###  ', '  ###  ', '  ###  '],
  C: [' ######', '##     ', '##     ', '##     ', '##     ', '##     ', ' ######'],
  H: ['##   ##', '##   ##', '##   ##', '#######', '##   ##', '##   ##', '##   ##'],
  I: ['######', '  ##  ', '  ##  ', '  ##  ', '  ##  ', '  ##  ', '######'],
  S: [' ######', '##     ', '##     ', ' ##### ', '     ##', '     ##', '###### '],
  T: ['#######', '  ###  ', '  ###  ', '  ###  ', '  ###  ', '  ###  ', '  ###  '],
  A: ['  ###  ', ' ## ## ', '##   ##', '##   ##', '#######', '##   ##', '##   ##'],
  ' ': ['   ', '   ', '   ', '   ', '   ', '   ', '   '],
};
export { rng };
