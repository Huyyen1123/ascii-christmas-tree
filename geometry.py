"""Point-cloud container and math helpers shared by every part of the scene.

Each scene element is a :class:`Part`: sampled 3D points, each with a
position, a surface normal (for lighting), an RGB colour, the ASCII glyph used
to draw it, and the data the grow-in animation and the lights need.
"""

import numpy as np

TAU = 2.0 * np.pi

# Every point stores an index into this table (at most 16 entries: the web
# player packs the glyph into 4 bits).
CHARS = " .:+*o%#@^|\u2588-/\\'"   # \u2588 is a full block, for the banner
_CI = {c: i for i, c in enumerate(CHARS)}

# How a point is drawn.
LIT = 0        # ordinary lit surface (foliage, trunk, presents, garland)
RAMP = 1       # lit, and its glyph follows brightness (ornaments)
LIGHT = 2      # emissive fairy light that twinkles
STAR = 3       # emissive, gently pulsing (the star)
FOLIAGE = 4    # lit, glyph follows brightness (dense needles), '^' tips kept


def ci(c):
    return _CI[c]


class Part:
    """A cloud of points with per-point drawing and animation data."""

    FIELDS = {          # name: (per-point shape, dtype, default)
        'pos': ((3,), np.float32, 0.0),
        'nrm': ((3,), np.float32, 0.0),
        'col': ((3,), np.float32, 0.0),
        'ch': ((), np.uint8, 0),
        'kind': ((), np.uint8, LIT),
        'rise': ((), np.float32, 0.0),     # second at which the point grows in
        'dur': ((), np.float32, 0.8),      # how long growing in takes
        'pivot': ((3,), np.float32, 0.0),  # grows outward from here
        'tw': ((), np.float32, 0.0),       # twinkles this many times per loop
        'tph': ((), np.float32, 0.0),      # twinkle phase
    }

    def __init__(self, pos, nrm, col, ch, **extra):
        pos = np.asarray(pos, np.float32).reshape(-1, 3)
        n = len(pos)
        given = dict(pos=pos, nrm=nrm, col=col, ch=ch, **extra)
        for name, (shape, dt, default) in self.FIELDS.items():
            v = given.get(name, default)
            setattr(self, name, np.broadcast_to(np.asarray(v, dt), (n,) + shape).copy())
        if 'pivot' not in extra:
            self.pivot = self.pos.copy()

    def __len__(self):
        return len(self.pos)

    @staticmethod
    def concat(parts):
        parts = [p for p in parts if len(p)]
        out = Part.__new__(Part)
        for name in Part.FIELDS:
            setattr(out, name, np.concatenate([getattr(p, name) for p in parts]))
        return out


def normalize(v, axis=-1):
    v = np.asarray(v, np.float64)
    n = np.linalg.norm(v, axis=axis, keepdims=True)
    return v / np.where(n < 1e-9, 1.0, n)


def smoothstep(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3 - 2 * x)


def sphere(n):
    """n roughly even points on the unit sphere (Fibonacci lattice)."""
    i = np.arange(n) + 0.5
    phi = np.arccos(1 - 2 * i / n)
    th = np.pi * (1 + 5 ** 0.5) * i
    return np.stack([np.cos(th) * np.sin(phi), np.cos(phi), np.sin(th) * np.sin(phi)], -1)
