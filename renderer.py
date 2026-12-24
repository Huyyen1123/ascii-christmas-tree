"""3D projection, z-buffered rasterisation and ANSI true-colour output.

The same pipeline as the flower bouquet: rotate, perspective-project, keep
the nearest point per character cell, light it, ink silhouette edges, then
pick a glyph.  On top of that: the tree grows in during the opening, fairy
lights and the star glow (they ignore the lighting), snow falls in world
space, and the "MERRY CHRISTMAS" banner sits still above the tree.
"""

import numpy as np

from geometry import CHARS, FOLIAGE, LIGHT, RAMP, STAR, TAU, smoothstep
from geometry import ci

BG = (0, 0, 0)
CSI = '\x1b['
BANNER_GAP = 2                       # blank rows between banner and tree


class Renderer:
    def __init__(self, scene, period=15.0, tilt_deg=10.0, cam_dist=3.6,
                 cell_aspect=2.05, snow=None, banner=None, grow=True):
        self.s = scene
        self.period = period
        self.tilt = np.radians(tilt_deg)
        self.D = cam_dist
        self.aspect = cell_aspect
        self.snow = snow
        self.banner = banner
        self.grow = grow
        self.emissive = (scene.kind == LIGHT) | (scene.kind == STAR)
        self.light_pts = scene.kind == LIGHT
        self.star_pts = scene.kind == STAR
        self.ramp_pts = scene.kind == RAMP
        self.fol_pts = (scene.kind == FOLIAGE) & (scene.ch != ci('^'))
        r = np.hypot(scene.pos[:, 0], scene.pos[:, 2])
        self.radius = float(np.percentile(r, 99.7))
        self._measure_extent()

        L = np.array([-0.45, 0.65, -0.62], np.float32)   # light: upper-left-front
        self.light = L / np.linalg.norm(L)
        H = self.light + np.array([0, 0, -1], np.float32)
        self.half = H / np.linalg.norm(H)

        self.chars = np.array(list(CHARS))
        # Lighter stand-ins for glyphs in shadow, so shading reads through
        # glyph density as well as colour.
        dim = {'*': '+', '%': 'o', 'o': '+', '+': ':', '=': '-', '~': '-',
               ':': '.', '#': '%', '-': '.', "'": '.', '^': '+', '|': ':', '@': '%'}
        dimmer = {k: ('.' if v not in '.:' else v) for k, v in dim.items()}
        dimmer.update({'%': '+', '#': 'o', '*': ':', 'o': ':', '+': '.', '@': 'o', '^': ':'})
        lut = lambda m: np.array([CHARS.index(m.get(c, c)) for c in CHARS], np.uint8)
        self.dim1, self.dim2 = lut(dim), lut(dimmer)
        self.ramp = np.array([CHARS.index(c) for c in '.:+*o%@'], np.uint8)
        self.fol_ramp = np.array([CHARS.index(c) for c in ':+**%%#'], np.uint8)
        self._esc = {}

    # ------------------------------------------------------------------
    def _matrix(self, t):
        a = TAU * t / self.period
        c, s = np.cos(a), np.sin(a)
        Ry = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], np.float32)
        ct, st = np.cos(self.tilt), np.sin(self.tilt)
        Rx = np.array([[1, 0, 0], [0, ct, st], [0, -st, ct]], np.float32)
        return Rx @ Ry

    def _measure_extent(self):
        """Screen extent of the scene over a full turn (scale never changes)."""
        sub = self.s.pos[::5]
        mx = my_top = my_bot = 0.0
        for t in np.linspace(0, self.period, 24, endpoint=False):
            Pc = sub @ self._matrix(t).T
            persp = self.D / (Pc[:, 2] + self.D)
            mx = max(mx, float(np.percentile(np.abs(Pc[:, 0] * persp), 99.9)))
            y = Pc[:, 1] * persp
            my_top = max(my_top, float(y.max()))
            my_bot = max(my_bot, float(-y.min()))
        self.ext_x, self.ext_top, self.ext_bot = mx, my_top, my_bot

    def _fit(self, W, H):
        """Scale and vertical centre that fit the scene into W x H cells."""
        k_h = (H - 1.5) / (self.ext_top + self.ext_bot)
        k_w = (W / 2 - 1) / (self.ext_x * self.aspect)
        k = min(k_h, k_w)
        cy = 0.75 + self.ext_top * k + (H - 1.5 - (self.ext_top + self.ext_bot) * k) / 2
        return k, cy

    def grow_factor(self, t):
        """0 = not grown in yet, 1 = fully grown, per point."""
        if not self.grow:
            return np.ones(len(self.s.pos), np.float32)
        return smoothstep((t - self.s.rise) / self.s.dur).astype(np.float32)

    def _twinkle(self, t):
        s = self.s
        w = 0.5 + 0.5 * np.sin(TAU * np.maximum(s.tw, 1) * t / self.period + s.tph)
        # tw = 0: a steady light with a faint shimmer; otherwise a full twinkle.
        return np.where(s.tw == 0, 0.82 + 0.18 * w, 0.2 + 0.8 * w ** 2), w

    # ------------------------------------------------------------------
    def project(self, t, W, H):
        """Return (char-index grid, rgb-int grid, -1 = empty) for time t."""
        chars = np.zeros((H, W), np.uint8)
        colors = np.full((H, W), -1, np.int32)
        top = 0
        if self.banner is not None and H >= 30 and W >= self.banner.width + 2:
            rows, cols, g, rgb = self.banner.cells(t, W)
            ok = rows + 1 < H
            q = (np.clip(rgb, 0, 1) * 255).astype(np.int32)
            q = ((q >> 4) << 4) | 8
            chars[rows[ok] + 1, cols[ok]] = g[ok]
            colors[rows[ok] + 1, cols[ok]] = (q[ok, 0] << 16) | (q[ok, 1] << 8) | q[ok, 2]
            top = 1 + 7 + BANNER_GAP
        c, k = self._scene(t, W, H - top)
        chars[top:], colors[top:] = c, k
        return chars, colors

    def _scene(self, t, W, H):
        s = self.s
        f = self.grow_factor(t)
        vis = f > 0.02
        f = f[vis]
        pivot = s.pivot[vis]
        P = pivot + (s.pos[vis] - pivot) * f[:, None]
        col = s.col[vis].copy()
        chs = s.ch[vis].copy()
        emis = self.emissive[vis]
        ramp = self.ramp_pts[vis]
        fol = self.fol_pts[vis]
        # Lights burn or twinkle; the star sparkles and flashes as it appears.
        lt = self.light_pts[vis]
        st = self.star_pts[vis]
        glows = lt | st
        if glows.any():
            b, w = self._twinkle(t)
            b, w = b[vis], w[vis]
            col[lt] *= b[lt][:, None]
            steady = (s.tw[vis] == 0)[lt]
            chs[lt] = np.where(steady, ci('o'),
                               np.where(b[lt] > 0.62, ci('*'), np.where(b[lt] > 0.4, ci('+'), ci('.'))))
            flash = 1 - f[st]
            col[st] = np.clip(col[st] * (0.72 + 0.28 * w[st])[:, None] + flash[:, None] * 0.8, 0, 1)

        M = self._matrix(t)
        Pc = P @ M.T
        Nc = s.nrm[vis] @ M.T
        if st.any():
            # The star always faces the viewer (only the camera tilt applies),
            # so its five points read on every frame of the turn.
            ct, sn = np.cos(self.tilt), np.sin(self.tilt)
            Rx = np.array([[1, 0, 0], [0, ct, sn], [0, -sn, ct]], np.float32)
            Pc[st] = P[st] @ Rx.T
        if self.snow is not None:
            # Snow lives in world space: only the camera tilt applies.
            ct, sn = np.cos(self.tilt), np.sin(self.tilt)
            Rx = np.array([[1, 0, 0], [0, ct, sn], [0, -sn, ct]], np.float32)
            sp, snrm, scol, sch, al = self.snow.state(t)
            fade = np.clip(t / 2.0, 0, 1) if self.grow else 1.0
            keep = al * fade > 0.1
            Pc = np.concatenate([Pc, sp[keep] @ Rx.T])
            Nc = np.concatenate([Nc, snrm[keep]])
            col = np.concatenate([col, scol[keep] * fade])
            chs = np.concatenate([chs, sch[keep]])
            emis = np.concatenate([emis, np.ones(keep.sum(), bool)])
            ramp = np.concatenate([ramp, np.zeros(keep.sum(), bool)])
            glows = np.concatenate([glows, np.zeros(keep.sum(), bool)])
            st = np.concatenate([st, np.zeros(keep.sum(), bool)])
            fol = np.concatenate([fol, np.zeros(keep.sum(), bool)])

        k, cy = self._fit(W, H)
        depth = Pc[:, 2] + self.D
        persp = self.D / depth
        sx = (W / 2 + Pc[:, 0] * persp * k * self.aspect).astype(np.int32)
        sy = (cy - Pc[:, 1] * persp * k).astype(np.int32)
        ok = (sx >= 0) & (sx < W) & (sy >= 0) & (sy < H)
        idx = sy[ok] * W + sx[ok]
        z = depth[ok]

        # Z-buffer: keep only the nearest point that lands in each cell.
        z = z.astype(np.float32)          # same precision as the buffer, or ties are lost
        zbuf = np.full(W * H, np.inf, np.float32)
        np.minimum.at(zbuf, idx, z)
        win = z <= zbuf[idx]
        src = np.flatnonzero(ok)[win]
        cell = idx[win]

        # Lighting (two-sided Lambert + Blinn specular + depth cueing).
        n = Nc[src]
        n = n * np.where(n[:, 2:3] > 0, -1.0, 1.0)
        diff = np.clip(n @ self.light, 0, 1)
        spec = np.clip(n @ self.half, 0, 1) ** 24
        cue = np.clip(1.08 - 0.25 * (Pc[src, 2] + self.radius) / (2 * self.radius), 0.7, 1.1)
        shade = np.minimum((0.55 + 0.55 * diff) * cue, 1.0)

        # Silhouette outlines: darken a cell when a neighbour is clearly nearer.
        zb = zbuf.reshape(H, W)
        near = np.full((H, W), np.inf, np.float32)
        near[1:, :] = np.minimum(near[1:, :], zb[:-1, :])
        near[:-1, :] = np.minimum(near[:-1, :], zb[1:, :])
        near[:, 1:] = np.minimum(near[:, 1:], zb[:, :-1])
        near[:, :-1] = np.minimum(near[:, :-1], zb[:, 1:])
        gap = zbuf[cell] - near.ravel()[cell]
        shade = shade * np.where(gap > 0.1, 0.55, 1.0)
        e = emis[src]
        shade = np.where(e, 1.0, shade)
        spec = np.where(e, 0.0, spec)
        rgbf = np.clip(col[src] * shade[:, None] + (0.2 * spec)[:, None], 0, 1)

        # Glow: the lights and the star bleed a little colour onto the
        # needles around them, and the star throws a soft halo into the dark.
        grid = np.zeros((W * H, 3), np.float32)
        grid[cell] = rgbf
        filled = np.zeros(W * H, bool)
        filled[cell] = True
        is_em = np.zeros(W * H, bool)
        is_em[cell] = e
        gl = glows[src]
        light_img = np.zeros((W * H, 3), np.float32)
        light_img[cell[gl]] = rgbf[gl]
        bloom = self._blur(light_img.reshape(H, W, 3), (0.35, 0.7, 1, 0.7, 0.35), (0.5, 1, 0.5)).reshape(-1, 3)
        lit_needles = filled & ~is_em
        grid[lit_needles] = np.clip(grid[lit_needles] + 0.3 * bloom[lit_needles], 0, 1)
        halo_c = np.zeros(W * H, bool)
        sg = st[src]
        if sg.any():
            star_img = np.zeros((W * H, 3), np.float32)
            star_img[cell[sg]] = rgbf[sg]
            halo = self._blur(star_img.reshape(H, W, 3), (0.2, 0.35, 0.55, 0.8, 1, 0.8, 0.55, 0.35, 0.2),
                              (0.3, 0.7, 1, 0.7, 0.3)).reshape(-1, 3) / 6.0
            strength = halo.max(axis=1)
            halo_c = ~filled & (strength > 0.14)
            grid[halo_c] = np.clip(halo[halo_c] * 1.4, 0, 0.7)

        rgb = (np.clip(grid, 0, 1) ** 0.78 * 255).astype(np.int32)

        out_c = np.zeros(W * H, np.uint8)
        out_k = np.full(W * H, -1, np.int32)
        g = chs[src]
        lum = shade * col[src].max(axis=1)
        g = np.where(~e & (lum < 0.36), self.dim1[g], g)
        g = np.where(~e & (lum < 0.18), self.dim2[g], g)
        r = ramp[src]
        if r.any():          # ornaments: glyph follows brightness, so they read round
            level = np.clip((lum[r] - 0.08) / 0.8, 0, 0.999)
            g[r] = self.ramp[(level * len(self.ramp)).astype(np.int32)]
        fo = fol[src]
        if fo.any():         # needles: denser glyphs where the light falls
            level = np.clip((lum[fo] - 0.06) / 0.6, 0, 0.999)
            g[fo] = self.fol_ramp[(level * len(self.fol_ramp)).astype(np.int32)]
        out_c[cell] = g
        if halo_c.any():
            out_c[halo_c] = np.where(strength[halo_c] > 0.3, ci(':'), ci('.'))
        drawn = filled | halo_c
        q = ((rgb[drawn] >> 4) << 4) | 8                      # 16 levels/channel
        out_k[drawn] = (q[:, 0] << 16) | (q[:, 1] << 8) | q[:, 2]
        return out_c.reshape(H, W), out_k.reshape(H, W)

    @staticmethod
    def _blur(img, kx, ky):
        """Separable blur of an (H, W, 3) image: kx across, then ky down."""
        def conv(a, k, axis):
            out = np.zeros_like(a)
            c = len(k) // 2
            n = a.shape[axis]
            for i, wgt in enumerate(k):
                d = i - c
                src = [slice(None)] * 3
                dst = [slice(None)] * 3
                src[axis] = slice(max(0, -d), n - max(0, d))
                dst[axis] = slice(max(0, d), n - max(0, -d))
                out[tuple(dst)] += wgt * a[tuple(src)]
            return out
        return conv(conv(img, kx, 1), ky, 0)

    # ------------------------------------------------------------------
    def frame(self, t, W, H):
        """Build a full ANSI frame string (cursor-home, no screen clear)."""
        chars, colors = self.project(t, W, H)
        glyph = self.chars[chars]
        esc = self._esc
        out = [CSI + 'H', CSI + '48;2;%d;%d;%dm' % BG]
        for y in range(H):
            row_c = colors[y].tolist()
            row_g = glyph[y].tolist()
            last = -2
            buf = []
            for x in range(W):
                c = row_c[x]
                if c < 0:
                    buf.append(' ')
                    continue
                if c != last:
                    e = esc.get(c)
                    if e is None:
                        e = esc[c] = CSI + '38;2;%d;%d;%dm' % (c >> 16, (c >> 8) & 255, c & 255)
                    buf.append(e)
                    last = c
                buf.append(row_g[x])
            out.append(''.join(buf))
            if y < H - 1:
                out.append('\r\n')
        return ''.join(out)
