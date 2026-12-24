"""Falling snow around the tree.

Each flake is a single point in world space (the tree turns underneath it).
A flake falls the full height of the scene a whole number of times per loop
and drifts side to side a whole number of times per loop, so the snow repeats
exactly every ``period`` seconds: the web page can loop it seamlessly.
Flakes fall in front of and behind the tree; the shared Z-buffer sorts out
which covers which.
"""

import numpy as np

from geometry import TAU, ci

TOP, BOTTOM = 1.25, -0.93


class Snow:
    def __init__(self, count=170, period=15.0, seed=11, radius=1.25):
        rng = np.random.default_rng(seed)
        self.n = count
        self.period = period
        r = radius * np.sqrt(rng.uniform(0.04, 1, count))
        th = rng.uniform(0, TAU, count)
        self.x0, self.z0 = r * np.cos(th), r * np.sin(th)
        self.falls = rng.choice([1, 2, 2, 3], count).astype(float)     # per loop
        self.y_off = rng.uniform(0, 1, count)
        self.drift_n = rng.integers(1, 4, count).astype(float)
        self.drift_a = rng.uniform(0.03, 0.09, count)
        self.phase = rng.uniform(0, TAU, count)
        big = rng.uniform(0, 1, count)
        self.ch = np.where(big < 0.3, ci('*'), np.where(big < 0.7, ci('.'), ci("'"))).astype(np.uint8)
        self.bright = np.where(big < 0.3, 1.0, rng.uniform(0.55, 0.85, count))
        self.col = np.array([0.90, 0.95, 1.0]) * self.bright[:, None]
        self.nrm = np.tile([0, 0, -1.0], (count, 1))

    def state(self, t):
        """World-space flakes at time t: pos, nrm, rgb, glyph."""
        P = self.period
        f = (self.falls * t / P + self.y_off) % 1.0
        y = TOP - (TOP - BOTTOM) * f
        w = TAU * self.drift_n * t / P + self.phase
        x = self.x0 + self.drift_a * np.sin(w)
        z = self.z0 + self.drift_a * 0.7 * np.cos(w)
        pos = np.stack([x, y, z], -1)
        # Melt into the ground and fade in at the top.
        fade = np.clip((y - BOTTOM) / 0.12, 0, 1) * np.clip((TOP - y) / 0.15, 0, 1)
        return pos, self.nrm, self.col * fade[:, None], self.ch, fade
