"""The "MERRY CHRISTMAS" banner drawn above the tree.

A hand-made 7-row block font.  The banner sits still (it doesn't turn with
the tree): letters alternate red and green with snow on their tops, appear
one by one at the end of the opening, then a gold shimmer sweeps across them
a whole number of times per loop so the animation repeats exactly.
"""

import numpy as np

from geometry import TAU, ci

FONT = {
    'M': ["##   ##", "### ###", "#######", "## # ##", "##   ##", "##   ##", "##   ##"],
    'E': ["#######", "##     ", "##     ", "###### ", "##     ", "##     ", "#######"],
    'R': ["###### ", "##   ##", "##   ##", "###### ", "## ##  ", "##  ## ", "##   ##"],
    'Y': ["##   ##", " ## ## ", "  ###  ", "  ###  ", "  ###  ", "  ###  ", "  ###  "],
    'C': [" ######", "##     ", "##     ", "##     ", "##     ", "##     ", " ######"],
    'H': ["##   ##", "##   ##", "##   ##", "#######", "##   ##", "##   ##", "##   ##"],
    'I': ["######", "  ##  ", "  ##  ", "  ##  ", "  ##  ", "  ##  ", "######"],
    'S': [" ######", "##     ", "##     ", " ##### ", "     ##", "     ##", "###### "],
    'T': ["#######", "  ###  ", "  ###  ", "  ###  ", "  ###  ", "  ###  ", "  ###  "],
    'A': ["  ###  ", " ## ## ", "##   ##", "##   ##", "#######", "##   ##", "##   ##"],
    ' ': ["   "] * 7,
}
ROWS = 7
RED = np.array([0.95, 0.16, 0.22])
GREEN = np.array([0.22, 0.85, 0.38])
GOLD = np.array([1.0, 0.86, 0.38])
SNOW = np.array([0.95, 0.97, 1.0])


class Banner:
    def __init__(self, text='MERRY CHRISTMAS', start=12.0, step=0.14, period=15.0):
        self.period = period
        cells = []          # (row, col, letter number)
        x = 0
        letter = 0
        for chr_ in text:
            glyph = FONT[chr_]
            for r, line in enumerate(glyph):
                for c, px in enumerate(line):
                    if px == '#':
                        cells.append((r, x + c, letter if chr_ != ' ' else -1))
            x += len(glyph[0]) + 1
            if chr_ != ' ':
                letter += 1
        self.width = x - 1
        a = np.array(cells)
        self.row, self.col, self.letter = a[:, 0], a[:, 1], a[:, 2]
        top = np.zeros(len(a), bool)
        for c in np.unique(self.col):
            m = np.flatnonzero(self.col == c)
            top[m[self.row[m] == self.row[m].min()]] = True
        self.snowcap = top & (self.row <= 1)
        self.base = np.where((self.letter % 2 == 0)[:, None], RED, GREEN)
        self.appear = start + step * self.letter
        self.last = float(self.appear.max()) + 0.4

    def cells(self, t, W):
        """(row, col, glyph index, rgb) for every lit banner cell at time t."""
        on = t >= self.appear
        x0 = (W - self.width) // 2
        u = self.col / max(self.width, 1)
        wave = 0.5 + 0.5 * np.cos(TAU * (2 * t / self.period - u))
        shine = wave ** 8
        rgb = self.base * (1 - 0.75 * shine[:, None]) + GOLD * 0.75 * shine[:, None]
        rgb = np.where(self.snowcap[:, None], SNOW, rgb)
        pop = np.clip((t - self.appear) / 0.3, 0, 1)        # flash white as it lands
        rgb = rgb + (1 - pop)[:, None] * (1 - rgb) * 0.8
        glyph = np.full(len(rgb), ci('█'), np.uint8)       # solid block letters
        return self.row[on], self.col[on] + x0, glyph[on], np.clip(rgb[on], 0, 1)
