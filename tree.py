"""The scene: a tall Norway spruce in the style of the big city-plaza
Christmas tree, covered in thousands of multicoloured lights and topped
with a spiky crystal star.

The tree is grown branch by branch: whorls of drooping, slightly ragged
branch sprays climb the trunk, longest at the bottom, so the silhouette is
a natural spruce rather than a stack of cones.  It stands on the Y axis
(ground at y = -0.93, star centre near y = 1.1) so it turns in place.

Every point records when it appears in the opening (``rise``) and what it
grows out of (``pivot``):

    0.0 - 1.0 s   snow settles on the ground, the trunk rises
    0.4 - 7.0 s   branches unfold whorl by whorl, bottom to top
    7.0 - 11.2 s  the lighting: lights switch on in a spiral sweep up the tree
    11.3 s        the star bursts on
"""

import numpy as np

import geometry as G
from geometry import FOLIAGE, LIGHT, LIT, STAR, TAU, Part, ci

GROUND = -0.93
Y_LOW, Y_TOP = -0.74, 1.0           # lowest branches, spire tip
BASE_R = 0.60                       # longest branches (bottom whorls)
WHORLS = 30
STAR_AT = 11.3
STAR_Y = Y_TOP + 0.09
GROWN = 12.4                        # everything has appeared by now


def reach(hn):
    """Branch length at normalised height hn (0 bottom, 1 tip)."""
    return BASE_R * (1 - hn) ** 0.85 + 0.025


def _branches(rng):
    """Every branch spray, plus the indices of outer needles where lights hang."""
    pos, nrm, col, rise, piv, tip_idx = [], [], [], [], [], []
    count = 0
    golden = np.pi * (3 - 5 ** 0.5)
    for w in range(WHORLS):
        hn = w / (WHORLS - 1)
        y0 = Y_LOW + (Y_TOP - 0.06 - Y_LOW) * hn
        nb = 8 + int(7 * (1 - hn))
        off = w * golden + rng.uniform(0, 0.4)
        whorl_len = rng.uniform(0.9, 1.08)               # some whorls reach further
        for b in range(nb):
            th = off + TAU * b / nb + rng.normal(0, 0.12)
            L = reach(hn) * whorl_len * rng.uniform(0.72, 1.15)
            yb = y0 + rng.normal(0, 0.012)
            n = int(6500 * L * L) + 60
            u = rng.uniform(0, 1, n) ** 0.55                 # most needles toward the tip
            v = rng.uniform(-1, 1, n)
            wid = L * 0.34 * np.sin(np.pi * (0.12 + 0.88 * u))   # spray, pointed tip
            lat = v * wid
            r = L * u
            # Spruce branches rise a little, then droop; the sides of each
            # spray hang lower than its spine.
            dy = L * (0.12 * u - (0.42 + 0.25 * (1 - hn)) * u * u) - 0.28 * np.abs(lat) + rng.normal(0, 0.006, n)
            c, s = np.cos(th), np.sin(th)
            x = r * c - lat * s
            z = r * s + lat * c
            p = np.stack([x, yb + dy, z], -1)
            radial = np.stack([np.full(n, c), np.zeros(n), np.full(n, s)], -1)
            nn = G.normalize(np.array([0, 1.0, 0]) * 0.8 + radial * 0.55
                             + rng.normal(0, 0.42, (n, 3)))
            g = rng.uniform(0, 1, n)
            dark = np.array([0.04, 0.24, 0.10])
            fresh = np.array([0.14, 0.50, 0.19])
            cc = dark + (fresh - dark) * (0.25 + 0.75 * u * g)[:, None]
            frost = (u > 0.8) & (rng.uniform(0, 1, n) < 0.04)
            cc[frost] = (0.80, 0.88, 0.92)
            pos.append(p); nrm.append(nn); col.append(cc)
            rise.append(np.full(n, 0.4 + 6.4 * hn) + 0.25 * u)      # spreads out along itself
            piv.append(np.broadcast_to([0, yb, 0], (n, 3)))
            tip_idx.append(count + np.flatnonzero(u > 0.55))
            count += n
    part = Part(np.concatenate(pos), np.concatenate(nrm), np.concatenate(col), ci('*'),
                kind=FOLIAGE, rise=np.concatenate(rise), dur=0.9, pivot=np.concatenate(piv))
    return part, np.concatenate(tip_idx)


def _trunk(rng):
    n = 2200
    th = rng.uniform(0, TAU, n)
    y = rng.uniform(GROUND, Y_LOW + 0.15, n)
    r = 0.06 + rng.normal(0, 0.003, n)
    pos = np.stack([r * np.cos(th), y, r * np.sin(th)], -1)
    nrm = np.stack([np.cos(th), np.zeros(n), np.sin(th)], -1)
    bark = rng.uniform(0.75, 1.0, n)[:, None] * np.array([0.38, 0.23, 0.11])
    ch = np.where(rng.uniform(0, 1, n) < 0.6, ci('|'), ci('#')).astype(np.uint8)
    return Part(pos, nrm, bark, ch, kind=LIT, rise=0.1 + 0.5 * (y - GROUND) / 0.35,
                dur=0.6, pivot=np.broadcast_to([0, GROUND, 0], (n, 3)))


def _ground(rng):
    n = 4200
    r = 0.62 * np.sqrt(rng.uniform(0, 1, n))
    th = rng.uniform(0, TAU, n)
    pos = np.stack([r * np.cos(th), GROUND + rng.normal(0, 0.004, n), r * np.sin(th)], -1)
    nrm = np.broadcast_to([0, 1.0, 0], (n, 3))
    col = rng.uniform(0.40, 0.66, n)[:, None] * np.array([0.88, 0.93, 1.0])
    ch = rng.choice([ci('.'), ci(':'), ci('*')], n, p=[0.5, 0.38, 0.12])
    return Part(pos, nrm, col, ch.astype(np.uint8), kind=LIT, rise=0.9 * r / 0.62, dur=0.5)


LIGHT_COLOURS = np.array([
    (1.00, 0.16, 0.14),     # red
    (0.18, 1.00, 0.32),     # green
    (0.25, 0.48, 1.00),     # blue
    (1.00, 0.58, 0.08),     # amber
    (1.00, 0.90, 0.30),     # yellow
    (0.80, 0.32, 1.00),     # violet
    (1.00, 0.95, 0.85),     # warm white
])
LIGHT_WEIGHTS = np.array([0.2, 0.17, 0.17, 0.14, 0.14, 0.08, 0.10])


def _lights(rng, fol, tips):
    nb = 3400
    pick = rng.choice(tips, nb, replace=False)
    p = fol.pos[pick].astype(np.float64)
    radial = G.normalize(p * np.array([1, 0, 1.0]))
    p = p + radial * 0.012 + np.array([0, 0.004, 0])          # just outside the needles
    hn = np.clip((p[:, 1] - Y_LOW) / (Y_TOP - Y_LOW), 0, 1)
    col = LIGHT_COLOURS[rng.choice(len(LIGHT_COLOURS), nb, p=LIGHT_WEIGHTS)]
    col = col * rng.uniform(0.85, 1.0, nb)[:, None]
    # Most lights burn steady with a faint shimmer (tw = 0 marks them);
    # one in five twinkles a whole number of times per loop.
    twinkly = rng.uniform(0, 1, nb) < 0.2
    tw = np.where(twinkly, rng.integers(2, 8, nb), 0).astype(np.float32)
    # The lighting sweeps up the tree in a spiral.
    ang = np.arctan2(p[:, 2], p[:, 0]) / TAU % 1.0
    rise = 7.0 + 3.6 * hn + 0.4 * ang + rng.uniform(0, 0.15, nb)
    return Part(p, radial, col, ci('*'), kind=LIGHT, rise=rise, dur=0.25,
                tw=tw, tph=rng.uniform(0, TAU, nb))


def _star(rng):
    """A crystal starburst: a filled five-point star with many sharp spikes.

    It lies in the plane facing the viewer (the renderer keeps it facing
    forward while the tree turns), so its outline reads on every frame.
    """
    c = np.array([0.0, STAR_Y, 0.0])
    pts, chs, bright = [], [], []
    ro, ri = 0.068, 0.029
    ang = np.pi / 2 + np.arange(10) * TAU / 10
    rr = np.where(np.arange(10) % 2 == 0, ro, ri)
    vx, vy = rr * np.cos(ang), rr * np.sin(ang)
    for i in range(10):                                   # the filled core
        j = (i + 1) % 10
        a, b = rng.uniform(0, 1, (2, 400))
        flip = a + b > 1
        a[flip], b[flip] = 1 - a[flip], 1 - b[flip]
        q = np.stack([a * vx[i] + b * vx[j], a * vy[i] + b * vy[j]], -1)
        d = np.hypot(q[:, 0], q[:, 1]) / ro
        pts.append(q)
        chs.append(np.where(d < 0.3, ci('@'), np.where(d < 0.6, ci('%'), ci('*'))))
        bright.append(1.2 - 0.25 * d)
    k = 24                                                # the spikes
    for i in range(k):
        a = TAU * i / k + np.pi / 2
        length = (0.15 if i % 2 == 0 else 0.095) * (1.2 if i % 6 == 0 else 1.0)
        t = np.linspace(0.05, 1, 60) ** 0.8
        q = np.stack([np.cos(a) * length * t, np.sin(a) * length * t], -1)
        deg = np.degrees(a) % 180
        g = (ci('-') if deg < 22.5 or deg >= 157.5 else
             ci('/') if deg < 67.5 else ci('|') if deg < 112.5 else ci('\\'))
        pts.append(q)
        chs.append(np.where(t < 0.25, ci('*'), g))
        bright.append(1.15 - 0.45 * t)
    q = np.concatenate(pts)
    m = len(q)
    pos = c + np.stack([q[:, 0], q[:, 1], rng.normal(0, 0.004, m)], -1)
    b = np.concatenate(bright)
    d = np.hypot(q[:, 0], q[:, 1])
    heart = np.clip(1 - d / 0.04, 0, 1)[:, None]
    ice = np.array([0.88, 0.95, 1.0]) * (1 - heart) + np.array([1.0, 0.94, 0.66]) * heart
    return Part(pos, np.tile([0, 0, -1.0], (m, 1)), np.clip(ice * b[:, None], 0, 1),
                np.concatenate(chs).astype(np.uint8),
                kind=STAR, rise=STAR_AT + 0.5 * d / 0.18, dur=0.35,
                tw=rng.integers(3, 9, m).astype(np.float32), tph=rng.uniform(0, TAU, m),
                pivot=np.broadcast_to(c, pos.shape))


def build(seed=7):
    rng = np.random.default_rng(seed)
    fol, tips = _branches(rng)
    scene = Part.concat([fol, _trunk(rng), _ground(rng), _lights(rng, fol, tips), _star(rng)])
    assert (scene.rise + scene.dur).max() <= GROWN
    return scene
