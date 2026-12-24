#!/usr/bin/env python3
"""Rotating 3D ASCII Christmas tree for the terminal.

Run:  python3 main.py            (Ctrl+C to quit)
      python3 main.py --fps 60 --period 15
"""

import argparse
import os
import shutil
import signal
import sys
import time

import banner
import snow
import tree
from renderer import BG, Renderer

ENTER = '\x1b[?1049h\x1b[?25l\x1b[?7l'          # alt screen, hide cursor, no wrap
LEAVE = '\x1b[0m\x1b[2J\x1b[H\x1b[?7h\x1b[?25h\x1b[?1049l'
SYNC_ON, SYNC_OFF = '\x1b[?2026h', '\x1b[?2026l'  # atomic frame updates


def term_size():
    sz = shutil.get_terminal_size((100, 40))
    return max(sz.columns, 20), max(sz.lines - 1, 10)


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--fps', type=float, default=30, help='target frame rate (default 30)')
    ap.add_argument('--period', type=float, default=15,
                    help='seconds per full rotation (default 15)')
    ap.add_argument('--seed', type=int, default=7, help='random seed for the tree')
    ap.add_argument('--snow', type=int, default=170, help='number of snowflakes')
    ap.add_argument('--no-snow', action='store_true', help='turn the snow off')
    ap.add_argument('--no-grow', action='store_true',
                    help='start with the tree already decorated')
    ap.add_argument('--no-banner', action='store_true', help='hide "MERRY CHRISTMAS"')
    ap.add_argument('--frames', type=int, default=0,
                    help='stop after N frames (0 = run forever)')
    args = ap.parse_args()

    if not sys.stdout.isatty():
        sys.exit('Please run this in an interactive terminal.')

    scene = tree.build(seed=args.seed)
    renderer = Renderer(scene, period=args.period,
                        snow=None if args.no_snow else snow.Snow(args.snow, period=args.period),
                        banner=None if args.no_banner else banner.Banner(period=args.period),
                        grow=not args.no_grow)
    out = sys.stdout
    raw = sys.stdout.buffer
    fd = sys.stdin.fileno() if sys.stdin.isatty() else None

    # Stop typed keys from echoing over the animation.
    old_attrs = None
    if fd is not None:
        try:
            import termios
            old_attrs = termios.tcgetattr(fd)
            new = termios.tcgetattr(fd)
            new[3] &= ~(termios.ECHO | termios.ICANON)
            termios.tcsetattr(fd, termios.TCSANOW, new)
        except Exception:
            old_attrs = None

    def restore():
        out.write(LEAVE)
        out.flush()
        if old_attrs is not None:
            import termios
            termios.tcsetattr(fd, termios.TCSADRAIN, old_attrs)

    def on_term(*_):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, on_term)

    bg = '\x1b[48;2;%d;%d;%dm' % BG
    out.write(ENTER + bg + '\x1b[2J')
    out.flush()

    frame_dt = 1.0 / args.fps
    size = None
    start = time.perf_counter()
    n = 0
    try:
        while True:
            tick = time.perf_counter()
            W, H = term_size()
            if (W, H) != size:                     # resized: repaint background once
                size = (W, H)
                out.write(bg + '\x1b[2J')
            frame = renderer.frame(tick - start, W, H)
            raw.write((SYNC_ON + frame + SYNC_OFF).encode())   # one write per frame
            raw.flush()
            n += 1
            if args.frames and n >= args.frames:
                break
            delay = frame_dt - (time.perf_counter() - tick)
            if delay > 0:
                time.sleep(delay)
    except KeyboardInterrupt:
        pass
    finally:
        restore()
    elapsed = time.perf_counter() - start
    if elapsed > 0 and n > 1:
        print(f'{n} frames, {n / elapsed:.1f} fps average')


if __name__ == '__main__':
    os.environ.setdefault('PYTHONUNBUFFERED', '1')
    main()
