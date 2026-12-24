# ASCII Christmas Tree

A cinematic Christmas scene made entirely of real text characters, rendered live in 3D in the browser. It's a gift from a programmer to someone special.

On a midnight-blue winter night, snow begins to fall on a dark screen:

1. A Christmas tree assembles itself from thousands of characters, bottom to top.
2. Its golden garland slowly lights up.
3. Red, gold, pink and icy-blue ornaments appear, and presents rise from the snow.
4. A golden star bursts on in a shower of particles.
5. **MERRY CHRISTMAS** shines above in glowing gold ASCII letters.
6. *Made with love, just for you ♡* fades in.

After that the tree keeps turning while its lights twinkle and the snow falls. A minimal **replay** restarts everything.

There are no images, videos or emoji in the scene. Every mark on the canvas is a character drawn from procedural 3D geometry, frame by frame.

## Web version (`docs/`)

| file | contents |
|------|----------|
| `docs/index.html` | the page: full-screen canvas, the message, the replay control |
| `docs/scene.js` | procedural geometry. The tree is 34 whorls of drooping branch sprays in seven layers. Also the trunk, a snowy ground plane, a spiral gold garland, glossy ornament spheres placed on real branch tips, twinkle lights, a five-point gold star, and ten presents with ribbons and bows. Plus the opening timeline and the heading's block font |
| `docs/engine.js` | the real-time renderer: Y-axis rotation, camera tilt, perspective projection onto a monospaced grid, a depth buffer, Lambert and specular lighting with silhouette shading, brightness-to-glyph ramps (`. : + x * #` for needles, `. o O @` for ornaments), soft glow around emissive characters, reflections of the lights in the snow, falling snow, the star's particle burst, and the glowing heading |
| `docs/app.js` | the sequence, resizing, replay, and automatic quality scaling (it draws fewer needles if a frame runs long) |

About 250,000 points are transformed, depth-tested and shaded every frame. In testing that took 7–10 ms a frame (60 fps) at desktop and phone sizes. The grid adapts to the screen: about 100 rows tall, and on narrow screens the heading wraps onto two lines. With *reduce motion* turned on, the page shows one still frame of the finished scene.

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
