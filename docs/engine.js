// Real-time ASCII renderer: rotate the point cloud about Y, tilt the camera,
// perspective-project onto a monospaced character grid, keep the nearest
// point per cell (depth buffer), light it, then draw each cell as a real
// character. Glow, reflections in the snow, falling snow, the star's particle
// burst and the heading are all made of characters too.

import { GLYPHS, G, K, GROUND, STAR_Y, T, FONT, rng, trunkHeight, TRUNK_H, giftDrop, GIFT_FALL } from './scene.js';
import { buildSanta, santaPose, santaActive, dropPoint, PART } from './santa.js';

const TAU = Math.PI * 2;
const PERIOD = 24;                       // seconds per turn
const TILT = 6 * Math.PI / 180;
const D = 5.0;                           // camera distance
const SANTA_SCALE = 1.0;
const ASPECT = 2.0;                      // a cell is twice as tall as it is wide
const L = norm([-0.45, 0.65, -0.62]);    // moonlight: upper left, in front
const HV = norm([L[0], L[1], L[2] - 1]); // half vector for highlights

function norm(v) { const n = Math.hypot(...v); return v.map(x => x / n); }
const smooth = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const backOut = x => { const c = 1.9; x -= 1; return 1 + (c + 1) * x * x * x + c * x * x; };

const FOL_RAMP = [G['.'], G[':'], G['+'], G['x'], G['*'], G['#']];
const ORN_RAMP = [G['.'], G[':'], G['o'], G['o'], G['O'], G['O']];
const DIM = new Uint8Array(GLYPHS.length).map((_, i) => i);
DIM[G['#']] = G['+']; DIM[G['|']] = G[':']; DIM[G['+']] = G['.']; DIM[G['o']] = G['.'];
DIM[G['@']] = G['o']; DIM[G['*']] = G['+']; DIM[G[':']] = G['.'];

export class Engine {
  constructor(canvas, scene) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.s = scene;
    this.stride = 1;
    this.colorCache = new Map();
    this.glowCache = new Map();
    // After this moment nothing grows any more (wind and twinkle go on).
    this.grownBy = T.star + 0.5;
    for (let i = 0; i < scene.n; i++) {
      const k = scene.kind[i];
      if (k !== K.FOLIAGE && k !== K.BRANCH && k !== K.TRUNK) this.grownBy = Math.max(this.grownBy, scene.rise[i] + scene.dur[i]);
    }
    this.sway = new Float32Array(scene.bEmerge.length * 2);
    this.bp = new Float32Array(scene.bEmerge.length);
    this.wa = new Float32Array(scene.n);
    for (let i = 0; i < scene.n; i++) {
      const r2 = scene.x[i] * scene.x[i] + scene.z[i] * scene.z[i], kd = scene.kind[i];
      this.wa[i] = kd === K.FOLIAGE || kd === K.BRANCH ? 0.0256 * r2 :
                   kd === K.ORNAMENT || kd === K.LIGHT || kd === K.GARLAND ? 0.006 * r2 : 0;
    }
    this.bLen = Float32Array.from(scene.bLen || []);
    // Santa, his sleigh and team.
    this.a = buildSanta();
    this.AN = new Float32Array(this.a.n * 3);            // view-space normals
    // Each present falls from where Santa dropped it to its place in the snow.
    // The drop point is turned into tree space at the moment it is dropped.
    const nGifts = 1 + Math.max(...Array.from(scene.bid).filter((b, i) => scene.kind[i] === K.GIFT));
    this.giftOff = new Float32Array(nGifts * 3);
    const base = new Array(nGifts);
    for (let i = 0; i < scene.n; i++) if (scene.kind[i] === K.GIFT && !base[scene.bid[i]]) base[scene.bid[i]] = [scene.px[i], scene.py[i], scene.pz[i]];
    for (let g = 0; g < nGifts; g++) {
      const td = giftDrop(g), [vx, vy, vz] = dropPoint(g);
      const a = TAU * td / PERIOD + 0.35, c = Math.cos(a), sn = Math.sin(a);
      const tx = vx * c - vz * sn, tz = vx * sn + vz * c;     // undo the camera's turn
      this.giftOff[g * 3] = tx - base[g][0]; this.giftOff[g * 3 + 1] = vy - base[g][1]; this.giftOff[g * 3 + 2] = tz - base[g][2];
      this.grownBy = Math.max(this.grownBy, td + GIFT_FALL);
    }
    this.grownBy = Math.max(this.grownBy, T.star + 0.6);
    this.measure();
    this.setSeed(1);
  }

  setSeed(seed) {
    // Snow and the star burst are drawn from a seed, so a replay matches.
    const R = rng(seed * 977 + 13);
    this.snow = Array.from({ length: 320 }, () => ({
      x: R.range(-1.9, 1.9), z: R.range(-1.9, 1.9), off: R(), speed: R.range(0.09, 0.22),
      da: R.range(0.02, 0.08), df: R.range(0.3, 0.9), ph: R() * TAU, big: R(),
    }));
    this.burst = Array.from({ length: 280 }, () => {
      const u = R() * 2 - 1, a = R() * TAU, sp = R.range(0.25, 1.15);
      const sq = Math.sqrt(1 - u * u);
      return { vx: sq * Math.cos(a) * sp, vy: u * sp + 0.15, vz: sq * Math.sin(a) * sp * 0.5,
               life: R.range(0.9, 2.3), hot: R() };
    });
  }

  // Screen extent of the tree, presents and star over a full turn, so the
  // scale fits the widest pose and never changes mid-spin.
  measure() {
    const s = this.s;
    let top = 0, bot = 0, side = 0;
    for (let a = 0; a < TAU; a += TAU / 16) {
      const c = Math.cos(a), sn = Math.sin(a), ct = Math.cos(TILT), st = Math.sin(TILT);
      for (let i = 0; i < s.n; i += 7) {
        if (s.kind[i] === K.GROUND) continue;
        const star = s.kind[i] === K.STAR;
        const x = star ? s.x[i] : s.x[i] * c + s.z[i] * sn;
        const z = star ? s.z[i] : -s.x[i] * sn + s.z[i] * c;
        const y2 = ct * s.y[i] + st * z, z2 = -st * s.y[i] + ct * z;
        const p = D / (z2 + D);
        top = Math.max(top, y2 * p); bot = Math.max(bot, -y2 * p);
        // Width follows the tree itself; presents may brush the edges.
        if (s.kind[i] !== K.GIFT) side = Math.max(side, Math.abs(x * p));
      }
    }
    this.ext = { top: top + 0.05, bot: bot + 0.03, side };
  }

  resize(cssW, cssH) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // Cell size: about a hundred rows on any screen, within sensible limits.
    const ch = Math.max(6.5, Math.min(12, cssH / 100));
    this.cw = ch / ASPECT;
    this.cols = Math.floor(cssW / this.cw);
    this.rows = Math.floor(cssH / ch);
    this.chh = ch;
    this.cssW = cssW; this.cssH = cssH;
    this.offX = (cssW - this.cols * this.cw) / 2;
    this.offY = (cssH - this.rows * ch) / 2;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.font = `700 ${(this.cw / 0.6).toFixed(2)}px "JetBrains Mono", ui-monospace, Menlo, monospace`;
    this.glowCache.clear();
    this.layoutHeading();
    // The scene fills the rows below the heading, leaving room for replay.
    const topRow = this.headRows + 2, bottomRow = this.rows - Math.max(3, Math.round(this.rows * 0.04));
    const avail = bottomRow - topRow;
    const kH = avail / (this.ext.top + this.ext.bot);
    const kW = (this.cols / 2 - 2) / (this.ext.side * ASPECT);
    this.k = Math.min(kH, kW);
    this.cy = topRow + this.ext.top * this.k + (avail - (this.ext.top + this.ext.bot) * this.k) / 2;
    {
      const ct = Math.cos(TILT), st = Math.sin(TILT);
      const y2 = ct * GROUND, p = D / (-st * GROUND + D);
      this.groundRow = this.cy - y2 * p * this.k;
    }
    const n = this.cols * this.rows;
    this.zbuf = new Float32Array(n);
    this.win = new Int32Array(n);
    this.refl = new Float32Array(n * 3);
    this.outCh = new Uint8Array(n);
    this.outCol = new Int32Array(n);
    // Faint stars in the sky above the tree, fixed in the window.
    const R = rng(91);
    this.sky = Array.from({ length: Math.round(n / 260) }, () => ({
      c: Math.floor(R() * this.cols), r: Math.floor(R() * this.rows * 0.75), ph: R() * TAU, f: R.range(0.3, 1.1), b: R.range(0.25, 0.6),
    }));
  }

  layoutHeading() {
    // "MERRY CHRISTMAS" on one line where it fits, otherwise on two.
    const one = this.textCells('MERRY CHRISTMAS');
    this.headLines = one.w + 4 <= this.cols ? [one] : [this.textCells('MERRY'), this.textCells('CHRISTMAS')];
    this.headRows = 2 + this.headLines.length * 8;
    const cells = [];
    let row = 2, letterBase = 0;
    for (const line of this.headLines) {
      const x0 = Math.floor((this.cols - line.w) / 2);
      for (const p of line.cells) cells.push({ c: x0 + p.c, r: row + p.r, letter: letterBase + p.letter, top: p.r === 0, u: (x0 + p.c) / this.cols });
      letterBase += line.letters;
      row += 8;
    }
    this.headCells = cells;
    this.headLetters = letterBase;
    this.headGlow = null;
  }

  textCells(text) {
    const cells = [];
    let x = 0, letter = 0;
    for (const chr of text) {
      const g = FONT[chr];
      g.forEach((line, r) => [...line].forEach((px, c) => { if (px === '#') cells.push({ r, c: x + c, letter }); }));
      x += g[0].length + 1;
      if (chr !== ' ') letter++;
    }
    return { cells, w: x - 1, letters: letter };
  }

  color(r, g, b) {
    const q = v => (v <= 0 ? 0 : v >= 1 ? 31 : (v * 31) | 0);
    const key = (q(r) << 10) | (q(g) << 5) | q(b);
    let s = this.colorCache.get(key);
    if (!s) {
      const e = v => Math.round(v * 255 / 31);
      s = `rgb(${e(key >> 10)},${e((key >> 5) & 31)},${e(key & 31)})`;
      this.colorCache.set(key, s);
    }
    return s;
  }

  glowSprite(r, g, b) {
    // A soft radial glow in one of a few dozen tints, cached.
    const q = v => Math.max(0, Math.min(3, Math.round(v * 3)));
    const key = (q(r) << 4) | (q(g) << 2) | q(b);
    let spr = this.glowCache.get(key);
    if (!spr) {
      const rad = Math.max(6, Math.ceil(this.cw * 3.2));
      spr = document.createElement('canvas');
      spr.width = spr.height = rad * 2;
      const c = spr.getContext('2d');
      const grad = c.createRadialGradient(rad, rad, 0, rad, rad, rad);
      const col = `${Math.round(q(r) * 85)},${Math.round(q(g) * 85)},${Math.round(q(b) * 85)}`;
      grad.addColorStop(0, `rgba(${col},0.55)`);
      grad.addColorStop(0.35, `rgba(${col},0.18)`);
      grad.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = grad;
      c.fillRect(0, 0, rad * 2, rad * 2);
      spr.rad = rad;
      this.glowCache.set(key, spr);
    }
    return spr;
  }

  // ------------------------------------------------------------------
  render(t) {
    const s = this.s, C = this.cols, Rw = this.rows;
    const zbuf = this.zbuf, win = this.win, refl = this.refl;
    // Per-branch growth (fast at first, then slowing) and how far the tree
    // reaches so far, for the camera's pull-back.
    const nbr = s.bEmerge.length, bp = this.bp;
    let reachNow = 0.05;
    for (let b = 0; b < nbr; b++) {
      const g = Math.min(1, Math.max(0, (t - s.bEmerge[b]) / s.bGrow[b]));
      bp[b] = 1 - (1 - g) * (1 - g);
      reachNow = Math.max(reachNow, bp[b] * this.bLen[b]);
    }
    // The camera starts close on the seed and pulls back as the tree grows,
    // keeping the ground where it will be once the tree is full grown.
    const hNow = trunkHeight(t) / TRUNK_H;
    const zoom = Math.max(1, Math.min(1 + 1.6 * Math.pow(1 - hNow, 1.3), this.ext.side / (reachNow * 1.2)));
    const anchor = this.groundRow;
    const k = this.k * zoom, cy = anchor + (this.cy - anchor) * zoom;
    zbuf.fill(Infinity); win.fill(-1); refl.fill(0);
    const ang = TAU * t / PERIOD + 0.35;
    const c = Math.cos(ang), sn = Math.sin(ang), ct = Math.cos(TILT), st = Math.sin(TILT);
    const grown = t >= this.grownBy;
    const kx = k * ASPECT, half = C / 2;

    // Projected positions are kept for shading; Y holds how young each
    // needle still is (young growth is a fresher, lighter green).
    if (!this.F || this.F.length !== s.n) {
      this.P = true; this.F = new Float32Array(s.n); this.Y = new Float32Array(s.n);
    }
    const F = this.F, Y = this.Y;
    const reflect = [];
    // Wind: each branch sways on its own phase; the tips move most.
    const sway = this.sway;
    for (let b = 0; b < nbr; b++) {
      const ph = s.bPhase[b];
      sway[b * 2] = Math.sin(1.05 * t + ph) * 0.7 + Math.sin(0.43 * t + ph * 1.7) * 0.3;
      sway[b * 2 + 1] = Math.cos(0.83 * t + ph * 1.3);
    }
    const gust = 0.85 + 0.15 * Math.sin(0.21 * t);
    const trunkH = trunkHeight(t);
    const trunkThick = 0.35 + 0.65 * smooth((t - T.trunkFrom) / (T.mature - T.trunkFrom));
    const trunkLean = 0.012 * Math.sin(0.6 * t);
    // The star rides with Santa on his last lap (held up, a little smaller),
    // then he lets it go and it glides onto the top of the tree.
    let starDX = 0, starDY = 0, starDZ = 0, starSc = 1;
    if (t < T.star) {
      const carry = tt => { const p = santaPose(tt); return [p.x, p.y + 0.42 - STAR_Y, p.z]; };
      if (t < T.starRelease) { [starDX, starDY, starDZ] = carry(t); starSc = 0.55; }
      else {
        const q = smooth((t - T.starRelease) / (T.star - T.starRelease)), [cx0, cy0, cz0] = carry(T.starRelease);
        starDX = cx0 * (1 - q); starDY = cy0 * (1 - q) + 0.12 * Math.sin(Math.PI * q); starDZ = cz0 * (1 - q);
        starSc = 0.55 + 0.45 * q;
      }
    }

    // Needles and branch spines: the hot loop, kept lean (local arrays, wind
    // strength precomputed per point). With a stride > 1 on slow devices it
    // draws every second or third needle.
    {
      const X = s.x, Yp = s.y, Z = s.z, BID = s.bid, U = s.u, SS = s.s, DYD = s.dyd, KD = s.kind, WA = this.wa;
      const folEnd = s.folEnd, stride = this.stride, FOL = K.FOLIAGE;
      for (let i = 0; i < folEnd; i += stride) {
        const b = BID[i];
        let x = X[i], y = Yp[i], z = Z[i], f = 1, youth = 0;
        if (!grown) {
          const p = bp[b], d = p - U[i];
          if (d <= 0) continue;
          f = d >= 0.05 ? 1 : smooth(d / 0.05);
          if (KD[i] === FOL) {
            // The side shoot grows out after the branch tip has passed.
            const shoot = d >= 0.3 ? 1 : smooth(d / 0.3), e = (shoot - SS[i]) / 0.1;
            if (e <= 0) continue;
            if (e < 1) f *= e * e * (3 - 2 * e);
          }
          if (f < 0.02) continue;
          y += DYD[i] * (1 - p) * 0.6;              // young branches droop less
          youth = d >= 0.55 ? 0 : 1 - smooth(d / 0.55);
        }
        const a = WA[i] * gust, b2 = b << 1, w1 = sway[b2 + 1];
        x += a * sway[b2]; z += a * 0.6 * w1; y += a * 0.25 * w1;
        const xr = x * c + z * sn, zr = -x * sn + z * c;
        const y2 = ct * y + st * zr, depth = -st * y + ct * zr + D;
        const pp = D / depth;
        const sx = (half + xr * pp * kx) | 0, sy = (cy - y2 * pp * k) | 0;
        if (sx < 0 || sx >= C || sy < 0 || sy >= Rw) continue;
        const cell = sy * C + sx;
        if (depth < zbuf[cell]) { zbuf[cell] = depth; win[cell] = i; F[i] = f; Y[i] = youth; }
      }
    }

    // Everything else on the tree: trunk, ground, garland, ornaments,
    // lights, the star and the presents.
    const X = s.x, Yp = s.y, Z = s.z, KD = s.kind, RISE = s.rise, DUR = s.dur, WA = this.wa;
    for (let i = s.folEnd; i < s.n; i++) {
      const kind = KD[i];
      let x = X[i], y = Yp[i], z = Z[i], f = 1, youth = 0;
      if (kind === K.TRUNK) {
        const hr = y - GROUND;
        if (hr > trunkH) continue;
        f = smooth((trunkH - hr) / 0.015 + 0.3);
        youth = 1 - smooth((trunkH - hr) / 0.3);         // a green leader at the tip
        x *= trunkThick; z *= trunkThick;
        x += trunkLean * (hr / TRUNK_H) * (hr / TRUNK_H);
      } else if (!grown) {
        f = smooth((t - RISE[i]) / DUR[i]);
        if (f < 0.02) continue;
        if (f < 1) {
          let sc = 1;
          if (kind === K.ORNAMENT) sc = 0.55 + 0.45 * Math.max(0, backOut(f));
          else if (kind === K.LIT) sc = f;
          if (sc !== 1) {
            const px = s.px[i], py = s.py[i], pz = s.pz[i];
            x = px + (x - px) * sc; y = py + (y - py) * sc; z = pz + (z - pz) * sc;
          }
        }
      }
      if (kind === K.STAR) {
        if (t < RISE[i]) continue;
        x = x * starSc + starDX; y = STAR_Y + (y - STAR_Y) * starSc + starDY; z = z * starSc + starDZ;
      } else if (kind === K.GIFT && t < RISE[i] + GIFT_FALL) {
        if (t < RISE[i]) continue;
        // Floating down: slow to start, gentle at the end, a little sway.
        const g3 = s.bid[i] * 3, q = smooth((t - RISE[i]) / GIFT_FALL), m = 1 - q;
        x += this.giftOff[g3] * m + 0.03 * Math.sin(6 * t + g3) * m;
        y += this.giftOff[g3 + 1] * m;
        z += this.giftOff[g3 + 2] * m;
      } else if (kind === K.ORNAMENT || kind === K.LIGHT || kind === K.GARLAND) {
        const a = WA[i] * gust;                         // decorations move with the boughs
        x += a * Math.sin(1.05 * t + y * 3); z += a * 0.6 * Math.cos(0.83 * t + y * 3);
      }
      let xr, zr;
      if (kind === K.STAR) { xr = x; zr = z; }                 // always faces the viewer
      else { xr = x * c + z * sn; zr = -x * sn + z * c; }
      const y2 = ct * y + st * zr, depth = -st * y + ct * zr + D;
      if (depth < 0.2) continue;
      const p = D / depth;
      const sx = (half + xr * p * kx) | 0, sy = (cy - y2 * p * k) | 0;
      if (sx >= 0 && sx < C && sy >= 0 && sy < Rw) {
        const cell = sy * C + sx;
        if (depth < zbuf[cell]) { zbuf[cell] = depth; win[cell] = i; F[i] = f; Y[i] = youth; }
      }
      // Lights, the star and the garland are mirrored in the snow.
      if ((kind === K.LIGHT || kind === K.STAR || (kind === K.GARLAND && (i & 3) === 0)) && f > 0.5) {
        const yr = 2 * GROUND - y;
        const xm = kind === K.STAR ? x : xr, zm = kind === K.STAR ? z : zr;
        const ym2 = ct * yr + st * zm, zm2 = -st * yr + ct * zm + D;
        const pm = D / zm2;
        const mx = (half + xm * pm * kx) | 0, my = (cy - ym2 * pm * k) | 0;
        if (mx >= 0 && mx < C && my >= 0 && my < Rw) reflect.push(my * C + mx, i);
      }
    }

    // Falling snow and the star's particle burst live in world space (only
    // the camera tilt applies); they are extra points in the same buffer.
    const extra = [];
    const pushExtra = (x, y, z, r, g, b, ch, glow) => {
      const y2 = ct * y + st * z, depth = -st * y + ct * z + D;
      if (depth < 0.3) return;
      const p = D / depth;
      const sx = (half + x * p * kx) | 0, sy = (cy - y2 * p * k) | 0;
      if (sx < 0 || sx >= C || sy < 0 || sy >= Rw) return;
      const cell = sy * C + sx;
      if (depth < zbuf[cell]) { zbuf[cell] = depth; win[cell] = -2 - extra.length; }
      extra.push({ r, g, b, ch, glow });
    };
    const H = 1.85 - GROUND;
    for (const f of this.snow) {
      const y = 1.85 - ((f.off * H + f.speed * t) % H);
      const x = f.x + f.da * Math.sin(f.df * t + f.ph), z = f.z + f.da * 0.7 * Math.cos(f.df * 1.3 * t + f.ph);
      const near = z < -0.9;
      const fade = Math.min(1, (y - GROUND) / 0.12) * Math.min(1, (1.85 - y) / 0.2);
      const b = (near ? 0.95 : 0.55 + 0.3 * f.big) * fade;
      if (b < 0.05) continue;
      pushExtra(x, y, z, 0.86 * b, 0.9 * b, b, near || f.big > 0.75 ? G['*'] : f.big > 0.4 ? G['.'] : G["'"], false);
    }
    // The seed: a small golden-brown seed drifts down and settles in the snow.
    if (t > T.seedFrom && t < T.sprout + 1.2) {
      const q = Math.min(1, (t - T.seedFrom) / (T.seedLand - T.seedFrom));
      const fall = q * q;                                 // accelerates as it falls
      const bounce = q >= 1 ? Math.max(0, Math.sin((t - T.seedLand) * 9) * 0.02 * Math.exp(-(t - T.seedLand) * 5)) : 0;
      const sy = 1.25 + (GROUND + 0.02 - 1.25) * fall + bounce;
      const sxw = 0.12 * (1 - fall) * Math.sin(t * 3);
      const fade = 1 - smooth((t - T.sprout - 0.2) / 0.9);
      const xr = sxw * c, zr = -sxw * sn;
      pushExtra(xr, sy, zr, 0.95 * fade, 0.7 * fade, 0.35 * fade, G['o'], q < 1);
      if (q < 1) pushExtra(xr, sy + 0.035, zr, 0.5, 0.4, 0.25, G["'"], false);   // a little trail
    }
    // The sprout's two seed leaves, open at the top of the young shoot.
    if (t > T.sprout && trunkH < 0.35) {
      const open = smooth((t - T.sprout) / 0.8) * (1 - smooth((trunkH - 0.18) / 0.17));
      const top = GROUND + Math.max(trunkH, 0.02);
      for (let j = 0; j < 14; j++) {
        const side = j % 2 ? 1 : -1, u = (j >> 1) / 6;
        const lx = side * u * 0.07 * open, ly = top + 0.03 * Math.sin(u * Math.PI) * open + u * 0.015;
        const xr = lx * c, zr = -lx * sn;
        pushExtra(xr, ly, zr, 0.45 * open, 0.95 * open, 0.4 * open, u > 0.5 ? G['*'] : G['+'], false);
      }
    }
    // Santa, the sleigh and the reindeer: animate each part, then place the
    // team on its flight path. They share the depth buffer with the tree, so
    // the tree hides them when they pass behind it.
    if (santaActive(t)) {
      const a = this.a, AN = this.AN, pose = santaPose(t);
      const cyw = Math.cos(pose.yaw), syw = Math.sin(pose.yaw);
      const cb = Math.cos(pose.bank), sb = Math.sin(pose.bank);
      const cp = Math.cos(pose.pitch), sp = Math.sin(pose.pitch);
      const wave = -(0.55 + 0.4 * Math.sin(7 * t));          // arm raised, waving
      const cw2 = Math.cos(wave), sw2 = Math.sin(wave);
      const S = SANTA_SCALE;
      this.santaAt = s.n;
      for (let j = 0; j < a.n; j++) {
        let x = a.x[j], y = a.y[j], z = a.z[j], nx = a.nx[j], ny = a.ny[j], nz = a.nz[j];
        const part = a.part[j];
        if (part === PART.ARM) {
          const px = a.px[j], py = a.py[j], pz = a.pz[j];
          const ry = y - py, rz = z - pz;
          y = py + ry * cw2 - rz * sw2; z = pz + ry * sw2 + rz * cw2;
          const ny2 = ny * cw2 - nz * sw2; nz = ny * sw2 + nz * cw2; ny = ny2;
        } else if (part === PART.LEG) {
          const al = 0.65 * Math.sin(10 * t + a.ph[j]), ca = Math.cos(al), sa = Math.sin(al);
          const px = a.px[j], py = a.py[j];
          const rx = x - px, ry = y - py;
          x = px + rx * ca - ry * sa; y = py + rx * sa + ry * ca;
          const nx2 = nx * ca - ny * sa; ny = nx * sa + ny * ca; nx = nx2;
        }
        if (part === PART.LEG || part === PART.DEER) y += 0.012 * Math.sin(10 * t + a.bp[j]);
        // pitch (about z), bank (about x), then yaw (about y)
        let x1 = x * cp - y * sp, y1 = x * sp + y * cp, z1 = z;
        let y2b = y1 * cb - z1 * sb, z2b = y1 * sb + z1 * cb;
        const xv = (x1 * cyw + z2b * syw) * S + pose.x, yv = y2b * S + pose.y, zv = (-x1 * syw + z2b * cyw) * S + pose.z;
        let mx = nx * cp - ny * sp, my = nx * sp + ny * cp, mz = nz;
        const my2 = my * cb - mz * sb; mz = my * sb + mz * cb; my = my2;
        AN[j * 3] = mx * cyw + mz * syw; AN[j * 3 + 1] = my; AN[j * 3 + 2] = -mx * syw + mz * cyw;
        const yy = ct * yv + st * zv, depth = -st * yv + ct * zv + D;
        if (depth < 0.3) continue;
        const pz2 = D / depth;
        const sx = (half + xv * pz2 * kx) | 0, sy = (cy - yy * pz2 * k) | 0;
        if (sx < 0 || sx >= C || sy < 0 || sy >= Rw) continue;
        const cell = sy * C + sx;
        if (depth < zbuf[cell]) { zbuf[cell] = depth; win[cell] = s.n + j; }
      }
      // A trail of golden sparkles left in the air behind the sleigh.
      const rate = 70, life = 1.6;
      for (let m = Math.floor(t * rate); m > (t - life) * rate; m--) {
        const te = m / rate;
        if (!santaActive(te)) continue;
        const age = t - te, pe = santaPose(te);
        const h1 = Math.sin(m * 12.9898) * 43758.5453, h2 = Math.sin(m * 78.233) * 12543.123, h3 = Math.sin(m * 37.719) * 24634.6345;
        const jx = (h1 - Math.floor(h1)) - 0.5, jy = (h2 - Math.floor(h2)) - 0.5, jz = (h3 - Math.floor(h3)) - 0.5;
        const x = pe.x - pe.fx * 0.2 + jx * (0.04 + 0.12 * age), y = pe.y + 0.06 + jy * (0.04 + 0.1 * age) - 0.05 * age;
        const z = pe.z - pe.fz * 0.2 + jz * (0.04 + 0.12 * age);
        const fade = 1 - age / life, tw = 0.6 + 0.4 * Math.sin(m * 1.7 + t * 9);
        const br = fade * tw;
        if (br < 0.08) continue;
        pushExtra(x, y, z, br, 0.8 * br, 0.38 * br, br > 0.65 ? G['*'] : br > 0.35 ? G['+'] : G['.'], br > 0.55);
      }
    }
    const bt = t - T.star;
    if (bt > 0 && bt < 2.6) {
      for (const p of this.burst) {
        if (bt > p.life) continue;
        const drag = (1 - Math.exp(-1.7 * bt)) / 1.7;
        const x = p.vx * drag, y = STAR_Y + p.vy * drag - 0.12 * bt * bt, z = p.vz * drag;
        const a = 1 - bt / p.life;
        const r = 1, g = 0.78 + 0.2 * p.hot * a, b = 0.3 + 0.55 * p.hot * a;
        pushExtra(x, y, z, r * a, g * a, b * a, a > 0.6 ? G['*'] : a > 0.3 ? G['+'] : G['.'], a > 0.35);
      }
    }

    // Reflections: soft colour on the snow under each light.
    for (let j = 0; j < reflect.length; j += 2) {
      const cell = reflect[j], i = reflect[j + 1];
      const w = s.kind[i] === K.STAR ? 0.16 : 0.09;
      for (const d of [0, -1, 1, C, -C]) {
        const q = cell + d;
        if (q < 0 || q >= C * Rw) continue;
        const ww = d === 0 ? w : w * 0.45;
        refl[q * 3] += s.r[i] * ww; refl[q * 3 + 1] += s.g[i] * ww; refl[q * 3 + 2] += s.b[i] * ww;
      }
    }

    this.draw(t, c, sn, ct, st, extra);
  }

  draw(t, c, sn, ct, st, extra) {
    const s = this.s, C = this.cols, Rw = this.rows, ctx = this.ctx;
    const zbuf = this.zbuf, win = this.win, refl = this.refl, F = this.F;
    const cw = this.cw, ch = this.chh, ox = this.offX, oy = this.offY;
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    ctx.font = this.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Faint stars in the sky.
    for (const p of this.sky) {
      if (win[p.r * C + p.c] !== -1) continue;
      const b = p.b * (0.55 + 0.45 * Math.sin(p.f * t + p.ph));
      ctx.fillStyle = this.color(0.6 * b, 0.7 * b, b);
      ctx.fillText(b > 0.42 ? '+' : '.', ox + (p.c + 0.5) * cw, oy + (p.r + 0.5) * ch);
    }

    const glows = [];
    let starX = -1, starY = -1, starA = 0;
    const cells = [];
    for (let cell = 0; cell < C * Rw; cell++) {
      const w = win[cell];
      if (w === -1) continue;
      let r, g, b, glyph, glow = 0;
      if (w <= -2) {
        const e = extra[-2 - w];
        r = e.r; g = e.g; b = e.b; glyph = e.ch;
        if (e.glow) glow = 0.8;
      } else if (w >= s.n) {
        // Santa and the team: lit like the presents, by the moon.
        const j = w - s.n, a = this.a, AN = this.AN;
        let nx = AN[j * 3], ny = AN[j * 3 + 1], nz = AN[j * 3 + 2];
        const ny2 = ct * ny + st * nz; nz = -st * ny + ct * nz; ny = ny2;
        if (nz > 0) { nx = -nx; ny = -ny; nz = -nz; }
        const diff = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
        const sp = Math.pow(Math.max(0, nx * HV[0] + ny * HV[1] + nz * HV[2]), 20);
        const shade = 0.52 + 0.7 * diff;
        r = a.r[j] * shade + 0.25 * sp; g = a.g[j] * shade + 0.25 * sp; b = a.b[j] * shade + 0.25 * sp + 0.04 * (1 - diff);
        glyph = a.ch[j];
        if (Math.max(r, g, b) < 0.2) glyph = DIM[glyph];
      } else {
        const i = w, kind = s.kind[i], f = F[i];
        if (kind === K.LIGHT || kind === K.STAR || kind === K.GARLAND) {
          let br;
          if (kind === K.LIGHT) {
            const wv = 0.5 + 0.5 * Math.sin(s.tw[i] * TAU * t / 3 + s.tph[i]);
            br = 0.3 + 0.75 * wv * wv;
            glyph = br > 0.7 ? G['*'] : br > 0.45 ? G['+'] : G['.'];
            if (br > 0.6) glow = br * 0.9;
          } else if (kind === K.STAR) {
            const wv = 0.5 + 0.5 * Math.sin(s.tw[i] * t + s.tph[i]);
            br = (0.78 + 0.3 * wv) + (1 - f) * 0.9;
            glyph = s.ch[i];
            if (glyph === G['@'] || glyph === G['#']) { starX = cell % C; starY = (cell / C) | 0; starA = f; }
            if ((cell & 3) === 0) glow = 0.7;
          } else {
            // The garland lights up slowly after it appears, then a soft
            // shimmer runs along it.
            const lit = smooth((t - s.rise[i] - 0.4) / 1.8);
            const shimmer = 0.82 + 0.18 * Math.sin(TAU * (s.tph[i] * 9 - t * 0.35));
            br = (0.3 + 0.95 * lit) * shimmer;
            glyph = s.ch[i];
            if (lit > 0.5 && (cell % 2) === 0) glow = 0.5 * lit;
          }
          br *= f;
          r = s.r[i] * br; g = s.g[i] * br; b = s.b[i] * br;
        } else {
          // Lit surfaces: rotate the normal like the point, face the camera.
          let nx = s.nx[i] * c + s.nz[i] * sn, nz = -s.nx[i] * sn + s.nz[i] * c, ny = s.ny[i];
          const ny2 = ct * ny + st * nz; nz = -st * ny + ct * nz; ny = ny2;
          if (nz > 0) { nx = -nx; ny = -ny; nz = -nz; }
          const diff = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
          const depth = zbuf[cell];
          const cue = Math.min(1.12, Math.max(0.55, 1.35 - 0.42 * (depth - D + 1)));
          // Silhouette: darken where a neighbour is clearly nearer.
          let edge = 1;
          const nb = Math.min(cell >= C ? zbuf[cell - C] : Infinity, cell + C < C * Rw ? zbuf[cell + C] : Infinity,
                              zbuf[cell - 1] ?? Infinity, zbuf[cell + 1] ?? Infinity);
          if (depth - nb > 0.08) edge = 0.55;
          let shade = (0.5 + 0.75 * diff) * cue * edge;
          let cr = s.r[i], cg = s.g[i], cb = s.b[i];
          const yo = this.Y[i];
          if (yo > 0 && (kind === K.FOLIAGE || kind === K.TRUNK)) {
            // fresh spring green on new growth
            cr += (0.42 - cr) * yo; cg += (0.92 - cg) * yo; cb += (0.34 - cb) * yo;
          }
          r = cr * shade; g = cg * shade; b = cb * shade;
          if (kind === K.ORNAMENT && f < 1) { const fl = (1 - f) * 0.9; r += fl; g += fl; b += fl; }
          // Night air: a cool blue tint in the shadows.
          b += 0.05 * (1 - diff);
          const lum = Math.max(r, g, b);
          if (kind === K.FOLIAGE) {
            glyph = FOL_RAMP[Math.min(5, Math.max(0, ((lum - 0.1) / 0.55 * 6) | 0))];
          } else if (kind === K.ORNAMENT) {
            const sp = Math.pow(Math.max(0, nx * HV[0] + ny * HV[1] + nz * HV[2]), 36);
            glyph = ORN_RAMP[Math.min(5, Math.max(0, ((lum - 0.05) / 0.75 * 6) | 0))];
            if (sp > 0.45) { glyph = G['@']; r += 0.6 * sp; g += 0.6 * sp; b += 0.6 * sp; }
          } else {
            glyph = s.ch[i];
            if (lum < 0.22) glyph = DIM[glyph];
            if (kind === K.GROUND) {
              r += refl[cell * 3]; g += refl[cell * 3 + 1]; b += refl[cell * 3 + 2];
              if (s.tw[i] > 0) {                     // a few snow crystals glint
                const gl = Math.max(0, Math.sin(1.3 * t + s.tph[i] * 7));
                if (gl > 0.92) { glyph = G['*']; r = g = b = 0.95; }
              }
            }
          }
          r *= f; g *= f; b *= f;
        }
      }
      cells.push(cell, glyph, r, g, b);
      if (glow > 0) glows.push(cell, r, g, b, glow);
    }

    // Glow underneath the characters.
    ctx.globalCompositeOperation = 'lighter';
    if (starA > 0.05 && starX >= 0) {
      const R = this.k * 0.55 * cw * ASPECT * (0.92 + 0.08 * Math.sin(t * 1.7));
      const gx = ox + (starX + 0.5) * cw, gy = oy + (starY + 0.5) * ch;
      const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, R);
      grad.addColorStop(0, `rgba(255,214,120,${0.34 * starA})`);
      grad.addColorStop(0.4, `rgba(255,190,90,${0.1 * starA})`);
      grad.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(gx - R, gy - R, R * 2, R * 2);
    }
    for (let j = 0; j < glows.length; j += 5) {
      const cell = glows[j];
      const spr = this.glowSprite(glows[j + 1], glows[j + 2], glows[j + 3]);
      ctx.globalAlpha = Math.min(1, glows[j + 4]);
      ctx.drawImage(spr, ox + (cell % C + 0.5) * cw - spr.rad, oy + (((cell / C) | 0) + 0.5) * ch - spr.rad);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // The characters.
    let last = '';
    for (let j = 0; j < cells.length; j += 5) {
      const cell = cells[j];
      const col = this.color(cells[j + 2], cells[j + 3], cells[j + 4]);
      if (col !== last) { ctx.fillStyle = col; last = col; }
      ctx.fillText(GLYPHS[cells[j + 1]], ox + (cell % C + 0.5) * cw, oy + (((cell / C) | 0) + 0.5) * ch);
    }

    this.drawHeading(t);
  }

  drawHeading(t) {
    const ht = t - T.heading;
    if (ht < 0) return;
    const ctx = this.ctx, cw = this.cw, ch = this.chh, ox = this.offX, oy = this.offY;
    const step = 1.5 / Math.max(1, this.headLetters - 1);
    // A soft gold glow behind the letters, drawn once and reused.
    if (!this.headGlow) {
      const g = document.createElement('canvas');
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      g.width = Math.round(this.cssW * dpr); g.height = Math.round((this.headRows + 3) * ch * dpr);
      const c2 = g.getContext('2d');
      c2.setTransform(dpr, 0, 0, dpr, 0, 0);
      c2.fillStyle = 'rgba(255,196,90,0.5)';
      c2.shadowColor = 'rgba(255,190,80,0.95)';
      c2.shadowBlur = ch * 2.2;
      for (const p of this.headCells) c2.fillRect(ox + p.c * cw, oy + p.r * ch + ch * 0.15, cw, ch * 0.7);
      this.headGlow = g;
    }
    const glowA = Math.min(1, ht / 2.2);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55 * glowA * (0.9 + 0.1 * Math.sin(t * 1.3));
    ctx.drawImage(this.headGlow, 0, 0, this.cssW, (this.headRows + 3) * ch);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    let last = '';
    for (const p of this.headCells) {
      const pop = Math.min(1, Math.max(0, (ht - p.letter * step) / 0.35));
      if (pop <= 0) continue;
      // Gold, lighter at the top of each letter, with a slow shimmer.
      const wave = Math.pow(0.5 + 0.5 * Math.cos(TAU * (t * 0.12 - p.u)), 10);
      let r = 1, g = 0.72 + (p.top ? 0.18 : 0) + 0.2 * wave, b = 0.26 + (p.top ? 0.25 : 0) + 0.5 * wave;
      const flash = 1 - pop;
      r = r * pop + flash; g = g * pop + flash; b = b * pop + flash;
      const col = this.color(r, g, b);
      if (col !== last) { ctx.fillStyle = col; last = col; }
      ctx.fillText(wave > 0.6 ? '@' : '#', ox + (p.c + 0.5) * cw, oy + (p.r + 0.5) * ch);
    }
  }
}
