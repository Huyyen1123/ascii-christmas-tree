#!/usr/bin/env python3
"""Pre-render the Christmas tree into a self-contained web page.

The opening (the tree growing in, then its decorations, lights and star)
plays once, then a seamless 15 s loop follows (rotation, twinkling lights and
snow all repeat exactly).  The page fades in the title and greeting as the
opening ends.

Local page:   python3 export_web.py; open web/index.html
Public site:  python3 export_web.py --out docs/index.html
"""

import argparse
import base64
import json
import os
import zlib

import numpy as np

import renderer
import snow
import tree
from geometry import CHARS

HERE = os.path.dirname(os.path.abspath(__file__))
W, H, N, P = 184, 96, 300, 15.0
INTRO, NI = 15.0, 300           # opening: 15 s at 20 fps


def main():
    ap = argparse.ArgumentParser(description='Render the tree into a web page.')
    ap.add_argument('--out', default=os.path.join(HERE, 'web', 'index.html'),
                    help='where to write the page (default: web/index.html)')
    args = ap.parse_args()
    scene = tree.build()
    # On the web the title and greeting are page text (crisp at any size),
    # so the frames hold only the tree; the terminal draws the block banner.
    r = renderer.Renderer(scene, period=P, snow=snow.Snow(count=240, period=P, radius=1.45))
    # By INTRO everything has grown in, so the P seconds that follow repeat
    # seamlessly (rotation, lights, shimmer and snow all have period P).
    assert tree.GROWN <= INTRO, 'opening must finish before the loop'
    times = [INTRO * i / NI for i in range(NI)] + [INTRO + P * i / N for i in range(N)]
    pal = {}
    frames = np.zeros((len(times), H * W), np.uint16)
    for i, t in enumerate(times):
        ch, col = r.project(t, W, H)
        ch, col = ch.ravel(), col.ravel()
        on = col >= 0
        idx = np.array([pal.setdefault(int(k), len(pal) + 1) for k in col[on]], np.uint16)
        frames[i, on] = (idx << 4) | ch[on].astype(np.uint16)
    assert len(pal) < 4096, len(pal)
    blob = base64.b64encode(zlib.compress(frames.astype('<u2').tobytes(), 9)).decode()
    palette = ['#%06x' % k for k, _ in sorted(pal.items(), key=lambda kv: kv[1])]
    meta = {'w': W, 'h': H, 'n': N, 'period': P, 'intro': INTRO, 'ni': NI,
            'title_at': 12.0, 'note_at': 13.4, 'chars': CHARS, 'palette': palette}
    tpl = open(os.path.join(HERE, 'web', 'template.html')).read()
    body = tpl.replace('__META__', json.dumps(meta)).replace('__BLOB__', blob)
    page = ('<!doctype html>\n<html lang="en"><head><meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            '<style>body{margin:0;font:14px system-ui,sans-serif}</style>\n'
            '</head><body>\n' + body + '\n</body></html>\n')
    out = os.path.abspath(args.out)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, 'w').write(page)
    print('wrote', out, f'({len(page) / 1e6:.1f} MB, {len(pal)} colours)')


if __name__ == '__main__':
    main()
