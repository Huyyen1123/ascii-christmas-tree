"""The scene: a full, wide Christmas fir decorated with red, gold and white
ornaments, draped gold garlands and warm twinkle lights, a glowing gold
star on top, and wrapped presents on a snowy mound.

The tree is grown branch by branch: whorls of drooping branch sprays climb
the trunk, longest at the bottom, so the outline is a natural layered fir.
It stands on the Y axis (ground at y = -0.93) so it turns in place.

Every point records when it appears in the opening (``rise``) and what it
grows out of (``pivot``):

    0.0 - 1.0 s   snow settles, the trunk rises
    0.4 - 7.0 s   branches unfold whorl by whorl, bottom to top
    6.6 - 9.0 s   gold garlands drape round the tree
    7.0 - 10.0 s  ornaments pop on
    8.4 - 10.4 s  presents appear underneath
    9.4 - 11.2 s  the twinkle lights switch on
    11.3 s        the star lights up
"""

import numpy as np

import geometry as G
from geometry import FOLIAGE, LIGHT, LIT, RAMP, STAR, TAU, Part, ci

GROUND = -0.93
Y_LOW, Y_TOP = -0.50, 0.98          # lowest whorl, spire tip
BASE_R = 0.86                       # longest branches (bottom whorls)
WHORLS = 34
STAR_AT = 11.3
STAR_Y = Y_TOP + 0.12
GROWN = 12.4                        # everything has appeared by now


def reach(hn):
    """Branch length at normalised height hn (0 bottom, 1 tip)."""
    return BASE_R * (1 - hn) ** 1.0 + 0.03


def _branches(rng):
    """Every branch spray; also the outer needles (for placing decorations)."""
    pos, nrm, col, rise, piv, tips = [], [], [], [], [], []
    count = 0
    golden = np.pi * (3 - 5 ** 0.5)
    for w in range(WHORLS):
        hn = w / (WHORLS - 1)
        y0 = Y_LOW + (Y_TOP - 0.05 - Y_LOW) * hn
        nb = 9 + int(8 * (1 - hn))
        off = w * golden + rng.uniform(0, 0.4)
        whorl_len = rng.uniform(0.93, 1.06)
        for b in range(nb):
            th = off + TAU * b / nb + rng.normal(0, 0.1)
            tier = (hn * 7.0) % 1.0                       # 7 visible layers, longest at each layer's foot
            L = reach(hn) * (1.1 - 0.32 * tier) * whorl_len * rng.uniform(0.86, 1.08)
            yb = y0 + rng.normal(0, 0.01)
            n = int(4600 * L * L) + 60
            u = rng.uniform(0, 1, n) ** 0.6                  # most needles toward the tip
            v = rng.uniform(-1, 1, n)
            wid = L * 0.36 * np.sin(np.pi * (0.12 + 0.88 * u))   # spray with a pointed tip
            lat = v * wid
            r = L * u
            # Branches rise a little, then droop; spray sides hang lower.
            dy = L * (0.10 * u - (0.27 + 0.08 * (1 - hn)) * u * u) - 0.22 * np.abs(lat) \
                + rng.normal(0, 0.005, n)
            c, s = np.cos(th), np.sin(th)
            p = np.stack([r * c - lat * s, yb + dy, r * s + lat * c], -1)
            radial = np.stack([np.full(n, c), np.zeros(n), np.full(n, s)], -1)
            nn = G.normalize(np.array([0, 1.0, 0]) * 0.8 + radial * 0.6
                             + rng.normal(0, 0.4, (n, 3)))
            g = rng.uniform(0, 1, n)
            dark = np.array([0.05, 0.30, 0.12])
            fresh = np.array([0.52, 0.95, 0.42])
            cc = dark + (fresh - dark) * (0.25 + 0.75 * (u ** 1.3) * g)[:, None]
            cc *= (1 - 0.25 * np.abs(v))[:, None]          # hanging edges sit in shadow
            pos.append(p); nrm.append(nn); col.append(cc)
            rise.append(np.full(n, 0.4 + 6.4 * hn) + 0.25 * u)
            piv.append(np.broadcast_to([0, yb, 0], (n, 3)))
            tips.append(count + np.flatnonzero(u > 0.7))
            count += n
    part = Part(np.concatenate(pos), np.concatenate(nrm), np.concatenate(col), ci('*'),
                kind=FOLIAGE, rise=np.concatenate(rise), dur=0.9, pivot=np.concatenate(piv))
    return part, np.concatenate(tips)


def _envelope(fol):
    """Outer radius of the foliage as a function of height (from the needles)."""
    y = fol.pos[:, 1]
    r = np.hypot(fol.pos[:, 0], fol.pos[:, 2])
    edges = np.linspace(y.min(), y.max(), 60)
    mids, rad = [], []
    for a, b in zip(edges[:-1], edges[1:]):
        m = (y >= a) & (y < b)
        if m.sum() > 50:
            mids.append((a + b) / 2)
            rad.append(np.percentile(r[m], 90))
    mids, rad = np.array(mids), np.array(rad)
    return lambda yy: np.interp(yy, mids, rad)


def _trunk(rng):
    n = 1800
    th = rng.uniform(0, TAU, n)
    y = rng.uniform(GROUND, Y_LOW + 0.1, n)
    r = 0.07 + rng.normal(0, 0.003, n)
    pos = np.stack([r * np.cos(th), y, r * np.sin(th)], -1)
    nrm = np.stack([np.cos(th), np.zeros(n), np.sin(th)], -1)
    bark = rng.uniform(0.75, 1.0, n)[:, None] * np.array([0.38, 0.23, 0.11])
    return Part(pos, nrm, bark, ci('|'), kind=LIT, rise=0.1 + 0.5 * (y - GROUND) / 0.35,
                dur=0.6, pivot=np.broadcast_to([0, GROUND, 0], (n, 3)))


def _snow_mound(rng):
    """A soft white mound of snow under the tree, lumpy at the edge."""
    n = 22000
    R = 1.32
    th = rng.uniform(0, TAU, n)
    edge = R * (0.92 + 0.08 * np.sin(5 * th) * np.cos(3 * th + 1))
    r = edge * np.sqrt(rng.uniform(0, 1, n))
    q = r / edge
    y = GROUND + 0.07 * (1 - q ** 2) + 0.018 * np.sin(9 * th + 4 * q) * (1 - q) + rng.normal(0, 0.004, n)
    pos = np.stack([r * np.cos(th), y, r * np.sin(th)], -1)
    nrm = G.normalize(np.stack([np.cos(th) * q * 0.4, np.ones(n), np.sin(th) * q * 0.4], -1))
    col = rng.uniform(0.78, 1.0, n)[:, None] * np.array([0.93, 0.96, 1.0])
    ch = rng.choice([ci('.'), ci(':'), ci('*')], n, p=[0.45, 0.35, 0.2]).astype(np.uint8)
    return Part(pos, nrm, col, ch, kind=LIT, rise=0.9 * q, dur=0.5)


def _garlands(rng, env):
    """Gold bead garlands draped in swags round the tree."""
    parts = []
    for k, (y0, y1, turns, phase) in enumerate([(-0.48, -0.08, 1.15, 0.3), (-0.12, 0.28, 1.1, 2.4),
                                                 (0.22, 0.56, 1.05, 4.6), (0.50, 0.76, 1.0, 1.2)]):
        n = 3200
        u = np.linspace(0, 1, n)
        th = phase + TAU * turns * u
        swags = 6
        y = y0 + (y1 - y0) * u - 0.075 * np.sin(np.pi * ((th - phase) * swags / TAU % 1.0))
        r = env(y) * 0.98 + 0.025
        centre = np.stack([r * np.cos(th), y, r * np.sin(th)], -1)
        pos = centre + rng.normal(0, 0.009, (n, 3))
        nrm = np.stack([np.cos(th), np.full(n, 0.3), np.sin(th)], -1)
        col = rng.uniform(0.9, 1.0, n)[:, None] * np.array([1.0, 0.82, 0.32])
        ch = rng.choice([ci('o'), ci(':'), ci('*')], n, p=[0.35, 0.35, 0.3]).astype(np.uint8)
        parts.append(Part(pos, nrm, col, ch, kind=LIT, rise=6.6 + 0.6 * k + 0.9 * u, dur=0.3))
    return Part.concat(parts)


ORNAMENT_COLOURS = np.array([
    (0.90, 0.07, 0.10),     # red
    (1.00, 0.76, 0.22),     # gold
    (0.94, 0.94, 0.90),     # white
    (0.75, 0.04, 0.08),     # deep red
])
ORNAMENT_WEIGHTS = np.array([0.36, 0.34, 0.18, 0.12])


def _ornaments(rng, fol, tips):
    unit = G.sphere(150)
    placed = []
    for i in rng.permutation(tips):
        if len(placed) >= 85:
            break
        p = fol.pos[i].astype(np.float64)
        if p[1] > Y_TOP - 0.12 or p[1] < Y_LOW - 0.1:
            continue
        if placed and np.min(np.linalg.norm(np.array(placed) - p, axis=1)) < 0.13:
            continue
        placed.append(p)
    parts = []
    for p in placed:
        hn = np.clip((p[1] - Y_LOW) / (Y_TOP - Y_LOW), 0, 1)
        rad = 0.046 - 0.016 * hn
        radial = G.normalize(p * np.array([1, 0, 1.0]))
        c = p + radial * rad * 0.4 - np.array([0, rad, 0])     # hangs below the tip
        colour = ORNAMENT_COLOURS[rng.choice(len(ORNAMENT_COLOURS), p=ORNAMENT_WEIGHTS)]
        ball = c + unit * rad
        cap = c + np.array([0, rad, 0]) + rng.normal(0, rad * 0.15, (12, 3))   # gold cap
        pos = np.concatenate([ball, cap])
        parts.append(Part(pos, np.concatenate([unit, np.tile([0, 1.0, 0], (12, 1))]),
                          np.concatenate([np.broadcast_to(colour, ball.shape),
                                          np.broadcast_to([1.0, 0.8, 0.35], cap.shape)]),
                          ci('o'), kind=RAMP, rise=7.0 + 2.6 * hn + rng.uniform(0, 0.3), dur=0.45,
                          pivot=np.broadcast_to(c, pos.shape)))
    return Part.concat(parts)


def _lights(rng, fol, tips):
    """Warm twinkle lights scattered over the branch tips."""
    nb = 750
    pick = rng.choice(tips, nb, replace=False)
    p = fol.pos[pick].astype(np.float64)
    radial = G.normalize(p * np.array([1, 0, 1.0]))
    p = p + radial * 0.012 + np.array([0, 0.004, 0])
    hn = np.clip((p[:, 1] - Y_LOW) / (Y_TOP - Y_LOW), 0, 1)
    warm = np.array([[1.0, 0.86, 0.45], [1.0, 0.95, 0.78], [1.0, 0.72, 0.25]])
    col = warm[rng.choice(3, nb, p=[0.45, 0.35, 0.2])]
    tw = rng.integers(2, 8, nb).astype(np.float32)
    rise = 9.4 + 1.6 * hn + rng.uniform(0, 0.2, nb)
    return Part(p, radial, col, ci('*'), kind=LIGHT, rise=rise, dur=0.25,
                tw=tw, tph=rng.uniform(0, TAU, nb))


def _star(rng):
    """A glowing gold sparkle: long rays up, down and across, shorter
    diagonals, and a bright core.  It always faces the viewer."""
    c = np.array([0.0, STAR_Y, 0.0])
    pts, bright = [], []
    core = rng.normal(0, 0.03, (1300, 2))
    pts.append(core)
    bright.append(1.4 - 4.5 * np.hypot(core[:, 0], core[:, 1]))
    rays = [(90, 0.34), (270, 0.22), (0, 0.27), (180, 0.27),
            (45, 0.15), (135, 0.15), (225, 0.12), (315, 0.12)]
    for deg, length in rays:
        a = np.radians(deg)
        t = rng.uniform(0, 1, 600) ** 1.4
        width = 0.026 * (1 - t) ** 1.5 + 0.002
        lat = rng.uniform(-1, 1, 600) * width
        d = np.array([np.cos(a), np.sin(a)])
        nrm2 = np.array([-d[1], d[0]])
        pts.append(np.outer(t * length, d) + np.outer(lat, nrm2))
        bright.append(1.25 - 0.75 * t)
    q = np.concatenate(pts)
    b = np.clip(np.concatenate(bright), 0.35, 1.35)
    m = len(q)
    pos = c + np.stack([q[:, 0], q[:, 1], rng.normal(0, 0.003, m)], -1)
    d = np.hypot(q[:, 0], q[:, 1])
    heart = np.clip(1 - d / 0.06, 0, 1)[:, None]
    gold = np.array([1.0, 0.76, 0.20]) * (1 - heart) + np.array([1.0, 0.97, 0.82]) * heart
    ch = np.where(d < 0.04, ci('@'), np.where(d < 0.09, ci('%'), np.where(d < 0.17, ci('*'), ci(':'))))
    return Part(pos, np.tile([0, 0, -1.0], (m, 1)), np.clip(gold * b[:, None], 0, 1),
                ch.astype(np.uint8), kind=STAR, rise=STAR_AT + 0.4 * d / 0.34, dur=0.35,
                tw=rng.integers(3, 9, m).astype(np.float32), tph=rng.uniform(0, TAU, m),
                pivot=np.broadcast_to(c, pos.shape))


RED = (0.80, 0.07, 0.10)
GREEN = (0.10, 0.48, 0.20)
GOLD = (0.96, 0.74, 0.24)
PRESENTS = [
    # angle round the tree, distance, (w, h, d), box, ribbon, turn
    (0.0, 1.00, (0.22, 0.22, 0.19), RED, GOLD, 0.0),
    (0.6, 1.03, (0.16, 0.14, 0.16), GREEN, GOLD, 0.4),
    (-0.55, 1.03, (0.15, 0.12, 0.15), GOLD, RED, -0.3),
    (1.2, 0.99, (0.13, 0.11, 0.13), RED, GOLD, 0.9),
    (-1.15, 0.99, (0.16, 0.17, 0.15), GREEN, GOLD, -0.7),
    (1.95, 0.99, (0.17, 0.13, 0.16), GOLD, RED, 0.2),
    (-1.95, 1.01, (0.15, 0.16, 0.15), RED, GOLD, 0.6),
    (2.6, 1.01, (0.18, 0.14, 0.17), GREEN, GOLD, -0.2),
    (-2.6, 0.99, (0.13, 0.10, 0.13), GOLD, RED, 1.1),
    (3.14, 0.97, (0.17, 0.18, 0.16), RED, GOLD, 0.3),
]


def _box(rng, cx, cz, size, colour, ribbon, turn, rise):
    w, h, d = size
    colour, ribbon = np.array(colour), np.array(ribbon)
    n = int(14000 * (w * h + h * d + w * d)) + 300
    face = rng.integers(0, 5, n)                          # no bottom face
    u, v = rng.uniform(-0.5, 0.5, (2, n))
    loc = np.zeros((n, 3))
    nrm = np.zeros((n, 3))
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
    on_rib = (np.abs(loc[:, 0]) < 0.08 * w) | (np.abs(loc[:, 2]) < 0.08 * d)
    col = np.where(on_rib[:, None], ribbon, colour) * rng.uniform(0.85, 1.0, n)[:, None]
    ch = np.where(on_rib, np.where(face == 0, ci('+'), ci('|')), ci('#')).astype(np.uint8)
    # The bow: two upright loops round a knot.
    a = rng.uniform(0, TAU, 700)
    side = np.where(np.arange(700) % 2 == 0, 1, -1)
    scale = min(1.0, w / 0.2)
    lw, lh = 0.05 * scale + 0.012, 0.035 * scale + 0.01
    bows = np.stack([side * (lw + lw * np.cos(a)) * 0.9, h + lh * (1 + np.sin(a)),
                     rng.normal(0, 0.004, 700)], -1)
    knot = np.array([0, h + 0.012, 0]) + rng.normal(0, 0.008, (40, 3))
    bows = np.concatenate([bows, knot])
    loc = np.concatenate([loc, bows])
    nrm = np.concatenate([nrm, np.tile([0, 0.3, -1.0], (len(bows), 1))])
    col = np.concatenate([col, np.broadcast_to(ribbon, (len(bows), 3)) * 1.05])
    ch = np.concatenate([ch, np.full(len(bows), ci('o'), np.uint8)])
    c, s = np.cos(turn), np.sin(turn)
    R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    base = np.array([cx, GROUND + 0.04, cz])
    pos = loc @ R.T + base
    return Part(pos, nrm @ R.T, np.clip(col, 0, 1), ch, kind=LIT, rise=rise, dur=0.6,
                pivot=np.broadcast_to(base, pos.shape))


def build(seed=7):
    rng = np.random.default_rng(seed)
    fol, tips = _branches(rng)
    env = _envelope(fol)
    parts = [fol, _trunk(rng), _snow_mound(rng), _garlands(rng, env),
             _ornaments(rng, fol, tips), _lights(rng, fol, tips), _star(rng)]
    for i, (ang, dist, size, colour, ribbon, turn) in enumerate(PRESENTS):
        a = ang - np.pi / 2                       # angle 0 faces the viewer at t = 0
        parts.append(_box(rng, dist * np.cos(a), dist * np.sin(a), size, colour, ribbon,
                          turn + a, 8.4 + 0.2 * i))
    scene = Part.concat(parts)
    assert (scene.rise + scene.dur).max() <= GROWN
    return scene
