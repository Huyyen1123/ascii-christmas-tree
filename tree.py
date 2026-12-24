"""The Christmas tree scene: tiered fir, trunk, snowy ground, garland,
ornaments, fairy lights, presents and a star on top.

The tree stands on the Y axis (ground at y = -0.93, star tip near y = 1.05)
so it turns in place.  Every point also records when it grows in during the
opening (``rise``) and what it grows out of (``pivot``):

    0.0 - 1.0 s   snow settles on the ground, the trunk rises
    0.5 - 7.5 s   the branches unfold tier by tier, bottom to top
    6.5 - 9.0 s   the gold garland winds up the tree
    7.0 - 10.0 s  ornaments pop on
    8.5 - 10.5 s  presents appear underneath
    9.5 - 11.5 s  the fairy lights switch on, bottom to top
    11.5 s        the star lights up
"""

import numpy as np

import geometry as G
from geometry import FOLIAGE, LIGHT, LIT, RAMP, STAR, TAU, Part, ci

GROUND = -0.93
STAR_AT = 11.5
GROWN = 12.4                     # everything has grown in by now

# Foliage tiers, bottom to top: (bottom y, height, bottom radius, top radius, tips)
TIERS = [
    (-0.62, 0.44, 0.64, 0.10, 10),
    (-0.40, 0.42, 0.55, 0.09, 9),
    (-0.18, 0.40, 0.46, 0.08, 9),
    (0.03, 0.37, 0.37, 0.06, 8),
    (0.23, 0.34, 0.28, 0.05, 7),
    (0.42, 0.30, 0.20, 0.03, 6),
    (0.60, 0.30, 0.12, 0.00, 5),
]
Y_LOW = TIERS[0][0]
Y_TOP = TIERS[-1][0] + TIERS[-1][1]


def _edge(R, tips, th):
    """Bottom-edge radius of a tier: scalloped into branch tips."""
    return R * (0.86 + 0.14 * np.abs(np.cos(tips * th / 2)))


def envelope(y):
    """Outer radius of the foliage at height y (mean over the scallops)."""
    y = np.asarray(y, np.float64)
    r = np.zeros_like(y)
    for yb, h, R, rt, _ in TIERS:
        s = np.clip((yb + h - y) / h, 0, 1)
        s = s ** (1 / 0.85)
        inside = (y >= yb) & (y <= yb + h)
        r = np.where(inside, np.maximum(r, rt + (0.93 * R - rt) * s), r)
    return r


def _foliage(rng):
    parts = []
    for k, (yb, h, R, rt, tips) in enumerate(TIERS):
        n = int(40000 * (R + rt) * h * 1.6) + 2500
        th = rng.uniform(0, TAU, n)
        s = np.sqrt(rng.uniform(0.0, 1.0, n))              # even over the area
        y = yb + h - h * s ** 0.85                          # branches droop
        r_out = rt + (_edge(R, tips, th) - rt) * s
        depth = rng.uniform(0, 1, n) ** 2 * 0.035            # bushy, not a shell
        r = np.maximum(r_out - depth, 0.0)
        y = y - depth * 0.3 + rng.normal(0, 0.006, n)
        pos = np.stack([r * np.cos(th), y, r * np.sin(th)], -1)
        radial = np.stack([np.cos(th), np.zeros(n), np.sin(th)], -1)
        nrm = G.normalize(radial * h + np.array([0, 1.0, 0]) * (R - rt) * 0.9
                          + rng.normal(0, 0.35, (n, 3)))    # needle sparkle
        # Deep green inside, fresher green at the tips, a little frost on top.
        g = rng.uniform(0, 1, n)
        dark = np.array([0.08, 0.42, 0.16])
        fresh = np.array([0.30, 0.86, 0.34])
        col = dark + (fresh - dark) * (0.35 + 0.65 * s * g)[:, None]
        frost = (s > 0.75) & (rng.uniform(0, 1, n) < 0.07)
        col[frost] = (0.86, 0.94, 0.98)
        ch = np.where(s > 0.9, ci('^'), ci('*')).astype(np.uint8)
        hn = (y - Y_LOW) / (Y_TOP - Y_LOW)
        parts.append(Part(pos, nrm, col, ch, kind=FOLIAGE,
                          rise=0.5 + 7.0 * np.clip(hn, 0, 1), dur=0.9,
                          pivot=np.stack([np.zeros(n), y, np.zeros(n)], -1)))
    return Part.concat(parts)


def _trunk(rng):
    n = 2600
    th = rng.uniform(0, TAU, n)
    y = rng.uniform(GROUND, Y_LOW + 0.1, n)
    r = 0.075 + rng.normal(0, 0.003, n)
    pos = np.stack([r * np.cos(th), y, r * np.sin(th)], -1)
    nrm = np.stack([np.cos(th), np.zeros(n), np.sin(th)], -1)
    bark = rng.uniform(0.75, 1.0, n)[:, None] * np.array([0.40, 0.24, 0.11])
    ch = np.where(rng.uniform(0, 1, n) < 0.6, ci('|'), ci('#')).astype(np.uint8)
    base = np.array([0, GROUND, 0])
    return Part(pos, nrm, bark, ch, kind=LIT, rise=0.1 + 0.6 * (y - GROUND) / 0.4,
                dur=0.6, pivot=np.broadcast_to(base, (n, 3)))


def _ground(rng):
    n = 6500
    r = 0.78 * np.sqrt(rng.uniform(0, 1, n))
    th = rng.uniform(0, TAU, n)
    pos = np.stack([r * np.cos(th), GROUND + rng.normal(0, 0.004, n), r * np.sin(th)], -1)
    nrm = np.broadcast_to([0, 1.0, 0], (n, 3))
    col = rng.uniform(0.38, 0.62, n)[:, None] * np.array([0.88, 0.93, 1.0])
    ch = rng.choice([ci('.'), ci(':'), ci('*')], n, p=[0.5, 0.38, 0.12])
    return Part(pos, nrm, col, ch.astype(np.uint8), kind=LIT, rise=0.9 * r / 0.78, dur=0.5)


def _helix(turns, y0, y1, n, phase=0.0, out=0.02):
    u = np.linspace(0, 1, n)
    y = y0 + (y1 - y0) * u
    th = phase + TAU * turns * u
    r = envelope(y) + out
    return u, th, y, r


def _garland(rng):
    u, th, y, r = _helix(3.2, -0.52, 0.72, 900, phase=0.4, out=0.012)
    y = y - 0.035 * np.abs(np.sin(5 * th / 2))               # sags between branches
    centre = np.stack([r * np.cos(th), y, r * np.sin(th)], -1)
    k = 6                                                     # points round the tinsel
    a = rng.uniform(0, TAU, (len(u), k))
    rad = 0.013
    offs = np.stack([np.cos(a) * np.cos(th)[:, None], np.sin(a), np.cos(a) * np.sin(th)[:, None]], -1)
    pos = (centre[:, None, :] + rad * offs).reshape(-1, 3)
    nrm = offs.reshape(-1, 3)
    m = len(pos)
    col = rng.uniform(0.8, 1.0, m)[:, None] * np.array([1.0, 0.78, 0.25])
    ch = rng.choice([ci('~'), ci('='), ci('*')], m, p=[0.45, 0.35, 0.2]).astype(np.uint8)
    rise = np.repeat(6.5 + 2.5 * u, k)
    return Part(pos, nrm, col, ch, kind=LIT, rise=rise, dur=0.3)


ORNAMENT_COLOURS = np.array([
    (0.92, 0.08, 0.12),     # red
    (1.00, 0.76, 0.20),     # gold
    (0.22, 0.42, 1.00),     # blue
    (0.88, 0.90, 0.96),     # silver
    (1.00, 0.40, 0.66),     # pink
])


def _ornaments(rng):
    parts = []
    unit = G.sphere(170)
    count = 0
    for k, (yb, h, R, rt, tips) in enumerate(TIERS[:-1]):
        n = max(3, 8 - k)
        off = rng.uniform(0, TAU)
        for j in range(n):
            th = off + TAU * j / n + rng.normal(0, 0.12)
            rad = 0.036 - 0.0025 * k
            y = yb + 0.05 + rng.uniform(0, 0.06)
            s = ((yb + h - y) / h) ** (1 / 0.85)
            r = rt + (_edge(R, tips, th) - rt) * s * 0.95 + rad * 0.6
            c = np.array([r * np.cos(th), y, r * np.sin(th)])
            colour = ORNAMENT_COLOURS[count % len(ORNAMENT_COLOURS)]
            count += 1
            pos = c + unit * rad
            hn = (y - Y_LOW) / (Y_TOP - Y_LOW)
            parts.append(Part(pos, unit, colour, ci('o'), kind=RAMP,
                              rise=7.0 + 2.6 * hn + rng.uniform(0, 0.3), dur=0.45,
                              pivot=np.broadcast_to(c, pos.shape)))
    return Part.concat(parts)


LIGHT_COLOURS = np.array([
    (1.00, 0.88, 0.55),     # warm white
    (1.00, 0.20, 0.22),     # red
    (0.30, 1.00, 0.42),     # green
    (0.35, 0.60, 1.00),     # blue
    (1.00, 0.82, 0.15),     # yellow
    (1.00, 0.35, 0.85),     # magenta
])


def _lights(rng):
    nb = 120
    u, th, y, r = _helix(4.5, -0.6, 0.78, nb, phase=2.2, out=0.03)
    th = th + rng.normal(0, 0.05, nb)
    centre = np.stack([r * np.cos(th), y, r * np.sin(th)], -1)
    k = 5
    offs = rng.normal(0, 0.006, (nb, k, 3))
    pos = (centre[:, None, :] + offs).reshape(-1, 3)
    radial = np.stack([np.cos(th), np.zeros(nb), np.sin(th)], -1)
    nrm = np.repeat(radial, k, axis=0)
    col = np.repeat(LIGHT_COLOURS[np.arange(nb) % len(LIGHT_COLOURS)], k, axis=0)
    tw = np.repeat(rng.integers(2, 8, nb), k).astype(np.float32)   # whole cycles per loop
    tph = np.repeat(rng.uniform(0, TAU, nb), k)
    rise = np.repeat(9.5 + 2.0 * u, k)
    return Part(pos, nrm, col, ci('*'), kind=LIGHT, rise=rise, dur=0.25, tw=tw, tph=tph)


def _star(rng):
    c = np.array([0.0, Y_TOP + 0.12, 0.0])
    ro, ri = 0.16, 0.068
    ang = np.pi / 2 + np.arange(10) * TAU / 10
    rr = np.where(np.arange(10) % 2 == 0, ro, ri)
    vx, vy = rr * np.cos(ang), rr * np.sin(ang)
    pts = []
    per = 520
    for i in range(10):                                   # fan of triangles
        j = (i + 1) % 10
        a, b = rng.uniform(0, 1, (2, per))
        flip = a + b > 1
        a[flip], b[flip] = 1 - a[flip], 1 - b[flip]
        pts.append(np.stack([a * vx[i] + b * vx[j], a * vy[i] + b * vy[j]], -1))
    p2 = np.concatenate(pts)
    m = len(p2)
    z = np.where(rng.uniform(0, 1, m) < 0.5, -0.016, 0.016)
    pos = c + np.stack([p2[:, 0], p2[:, 1], z], -1)
    nrm = np.stack([np.zeros(m), np.zeros(m), np.sign(z)], -1)
    # A bright centre fading to deeper gold at the points.
    d = np.hypot(p2[:, 0], p2[:, 1]) / ro
    col = np.array([1.0, 0.95, 0.62]) * (1 - d[:, None]) + np.array([1.0, 0.72, 0.12]) * d[:, None]
    ch = np.where(d < 0.25, ci('@'), np.where(d < 0.55, ci('%'), ci('*'))).astype(np.uint8)
    return Part(pos, nrm, col, ch, kind=STAR, rise=STAR_AT, dur=0.7,
                pivot=np.broadcast_to(c, pos.shape))


PRESENTS = [
    # centre x, centre z, (w, h, d), box colour, ribbon colour, turn
    (0.50, 0.40, (0.22, 0.17, 0.20), (0.85, 0.10, 0.14), (1.00, 0.80, 0.25), 0.3),
    (-0.50, 0.36, (0.17, 0.22, 0.17), (0.20, 0.38, 0.95), (0.92, 0.94, 1.00), -0.4),
    (0.02, -0.62, (0.20, 0.14, 0.24), (0.12, 0.62, 0.28), (0.95, 0.15, 0.18), 0.1),
    (-0.38, -0.46, (0.14, 0.12, 0.14), (1.00, 0.45, 0.70), (1.00, 0.95, 0.98), 0.8),
]


def _box(rng, cx, cz, size, colour, ribbon, turn, rise):
    w, h, d = size
    n = int(9000 * (w * h + h * d + w * d)) + 300
    face = rng.integers(0, 5, n)                          # no bottom face
    u, v = rng.uniform(-0.5, 0.5, (2, n))
    loc = np.zeros((n, 3))
    nrm = np.zeros((n, 3))
    # 0 top, 1 +x, 2 -x, 3 +z, 4 -z
    loc[face == 0] = np.stack([u * w, np.full(n, h), v * d], -1)[face == 0]
    nrm[face == 0] = (0, 1, 0)
    for f, sx in ((1, 1), (2, -1)):
        m = face == f
        loc[m] = np.stack([np.full(n, sx * w / 2), (v + 0.5) * h, u * d], -1)[m]
        nrm[m] = (sx, 0, 0)
    for f, sz in ((3, 1), (4, -1)):
        m = face == f
        loc[m] = np.stack([u * w, (v + 0.5) * h, np.full(n, sz * d / 2)], -1)[m]
        nrm[m] = (0, 0, sz)
    band_x = np.abs(loc[:, 0]) < 0.11 * w
    band_z = np.abs(loc[:, 2]) < 0.11 * d
    on_rib = band_x | band_z
    col = np.where(on_rib[:, None], ribbon, colour) * rng.uniform(0.85, 1.0, n)[:, None]
    ch = np.where(on_rib, ci('='), ci('#')).astype(np.uint8)
    # A bow on top: two little loops.
    bow = G.sphere(140) * np.array([0.035, 0.022, 0.02])
    bows = np.concatenate([bow + (0.03, h + 0.02, 0), bow + (-0.03, h + 0.02, 0)])
    loc = np.concatenate([loc, bows])
    nrm = np.concatenate([nrm, G.normalize(bows - (0, h + 0.02, 0))])
    col = np.concatenate([col, np.broadcast_to(ribbon, (len(bows), 3))])
    ch = np.concatenate([ch, np.full(len(bows), ci('o'), np.uint8)])
    c, s = np.cos(turn), np.sin(turn)
    R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    base = np.array([cx, GROUND, cz])
    pos = loc @ R.T + base
    return Part(pos, nrm @ R.T, col, ch, kind=LIT, rise=rise, dur=0.6,
                pivot=np.broadcast_to(base, pos.shape))


def build(seed=7):
    rng = np.random.default_rng(seed)
    parts = [_ground(rng), _trunk(rng), _foliage(rng), _garland(rng),
             _ornaments(rng), _lights(rng), _star(rng)]
    for i, (cx, cz, size, colour, ribbon, turn) in enumerate(PRESENTS):
        parts.append(_box(rng, cx, cz, size, np.array(colour), np.array(ribbon), turn, 8.5 + 0.5 * i))
    scene = Part.concat(parts)
    assert scene.rise.max() + scene.dur.max() <= GROWN + 0.5
    return scene
