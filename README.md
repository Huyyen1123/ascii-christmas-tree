# ASCII Christmas Tree

A cinematic Christmas scene made entirely of real text characters, rendered live in 3D in the browser. It's a gift from a programmer to someone special.

It opens like a magical time-lapse of a real evergreen growing on a midnight-blue winter night:

1. Snow falls on an empty snowy landscape. A seed drifts down and settles in the snow.
2. A sprout pushes through, opening two seed leaves.
3. The trunk climbs steadily upward, thickening as it goes, with a fresh green leader at its tip.
4. As the trunk passes each height, a ring of branches sprouts. Every branch grows on its own clock: it extends tip-first as a bare twig, curves and droops more as it lengthens, and puts out alternating side shoots that grow their own tufts of needles. New growth starts spring-green and darkens as it matures. The lower branches start first and grow longest, so the evergreen silhouette forms by itself. Wind moves the boughs throughout.
5. When the tree is mature, golden lights spiral round it, the garland lights up, red, gold, pink and icy-blue ornaments materialize, and presents rise from the snow.
6. A glowing golden star descends onto the top and lands in a burst of particles.
7. **MERRY CHRISTMAS** appears in glowing gold ASCII letters.

After that the tree keeps turning while its lights twinkle and the snow falls. A minimal **replay** restarts everything.

There are no images, videos or emoji in the scene. Every mark on the canvas is a character drawn from procedural 3D geometry, frame by frame.

## Web version (`docs/`)

| file | contents |
|------|----------|
| `docs/index.html` | the page: full-screen canvas and the replay control |
| `docs/scene.js` | procedural geometry and its growth data. The tree is 34 whorls of branches in seven layers; each branch has a woody spine and alternating side shoots carrying needle tufts, plus its own sprouting time and growth duration. Also the trunk, a snowy ground plane, a spiral gold garland, glossy ornament spheres placed on real branch tips, twinkle lights, a five-point gold star, and ten presents with ribbons and bows. Plus the opening timeline and the heading's block font |
| `docs/engine.js` | the real-time renderer: per-branch growth (tip-first extension, side shoots, drooping with age, young-growth colour), the trunk climbing from the seed, wind sway, the seed and sprout, the descending star, Y-axis rotation, camera tilt, perspective projection onto a monospaced grid, a depth buffer, Lambert and specular lighting with silhouette shading, brightness-to-glyph ramps (`. : + x * #` for needles, `. o O @` for ornaments), soft glow around emissive characters, reflections of the lights in the snow, falling snow, the star's particle burst, and the glowing heading |
| `docs/app.js` | the sequence, resizing, replay, and automatic quality scaling (it draws fewer needles if a frame runs long) |

About 300,000 points are grown, transformed, depth-tested and shaded every frame. In testing that took 11–17 ms a frame (about 60 fps) at desktop and phone sizes. The grid adapts to the screen: about 100 rows tall, and on narrow screens the heading wraps onto two lines. With *reduce motion* turned on, the page shows one still frame of the finished scene.

To run it locally, serve `docs/` (ES modules need http, not `file://`):

```bash
python3 -m http.server -d docs 8000   # then open http://localhost:8000
```

The site is static: GitHub Pages can serve `docs/`, and Vercel uses `vercel.json` (no build, output `docs`).

## Terminal version

The original Python renderer still runs in the terminal, with the same ideas in NumPy and ANSI true colour:

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python3 main.py              # Ctrl+C to quit
```

Options: `--fps 60`, `--period 15` (seconds per turn), `--snow 170`, `--no-snow`, `--no-grow` (start fully decorated), `--no-banner`.

| file | contents |
|------|----------|
| `main.py` | terminal entry point, terminal setup/restore, animation loop |
| `tree.py` | the scene: layered fir, trunk, snow mound, garlands, ornaments, lights, star and presents |
| `snow.py` | falling snow in world space |
| `banner.py` | the block-letter MERRY CHRISTMAS banner |
| `renderer.py` | grow-in animation, projection, Z-buffer, lighting, glyph shading, glow, ANSI output |
| `geometry.py` | point-cloud container and helpers |
