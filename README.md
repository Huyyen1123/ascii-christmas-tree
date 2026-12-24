# ASCII Christmas Tree

A cinematic Christmas scene made entirely of real text characters, rendered live in 3D in the browser. It's a gift from a programmer to someone special.

It opens like a magical time-lapse of a real evergreen growing on a black winter night:

1. Snow falls on an empty snowy landscape. A seed drifts down and settles in the snow.
2. A sprout pushes through, opening two seed leaves.
3. The trunk climbs steadily upward, thickening as it goes, with a fresh green leader at its tip.
4. As the trunk passes each height, a ring of branches sprouts. Every branch grows on its own clock: it extends tip-first as a bare twig, curves and droops more as it lengthens, and puts out alternating side shoots that grow their own tufts of needles. New growth starts spring-green and darkens as it matures. The lower branches start first and grow longest, so the evergreen silhouette forms by itself. Wind moves the boughs throughout.
5. When the tree is mature, golden lights spiral round it, the garland lights up, and red, gold, pink and icy-blue ornaments materialize. The camera, which started close on the seed, has pulled back as the tree grew.
6. **Santa Claus** flies in from the left in his red and gold sleigh, pulled by four galloping reindeer, waving, with a trail of golden sparkles. He circles the tree in 3D, passing in front of it and behind it (the depth buffer hides him behind the branches, and perspective makes him smaller when he is farther away). On his first two laps he drops the presents, which float down and land in the snow beneath the tree.
7. On his last lap he climbs over the treetop carrying the glowing golden star and sets it on the top, where it lands in a burst of particles.
8. He flies away into the distant night sky as **MERRY CHRISTMAS** appears in glowing gold ASCII letters.

After that the tree keeps turning while its lights twinkle and the snow falls, and every 20 seconds Santa comes back for a slow flyby across the sky behind the tree, alternating direction. A minimal **replay** restarts everything.

The page opens on a black screen with an **Open** button. Pressing it starts the music and the animation together (the press is the tap browsers require before they allow sound), and the window fades in.

**Music:** "Last Christmas" by Wham!, streamed from the official SoundCloud track through an invisible embedded player controlled with the SoundCloud Widget API (nothing is rehosted). It starts when you press Open, loops, and Replay restarts it. For local testing, `docs/audio/song.mp3` is used instead if present; audio files are never committed or deployed.

There are no images, videos or emoji in the scene. Every mark on the canvas is a character drawn from procedural 3D geometry, frame by frame.

## Web version (`docs/`)

| file | contents |
|------|----------|
| `docs/index.html` | the page: an Open screen, then the scene in a terminal-style window with a Replay button below |
| `docs/scene.js` | procedural geometry and its growth data. The tree is 34 whorls of branches in seven layers; each branch has a woody spine and alternating side shoots carrying needle tufts, plus its own sprouting time and growth duration. Also the trunk, a snowy ground plane, a spiral gold garland, glossy ornament spheres placed on real branch tips, twinkle lights, a five-point gold star, and ten presents with ribbons and bows. Plus the opening timeline and the heading's block font |
| `docs/santa.js` | Santa as a 3D point cloud: red coat with white trim, belt and buckle, face, white beard and moustache, red hat with fur band and pompom, a waving arm, a sack of presents, the red and gold sleigh with a scrolled front and curled gold runners, four reindeer with antlers, collars and bells and legs that gallop, and the harness and reins. Also his flight path: entrance, laps, the climb over the treetop, and the exit |
| `docs/engine.js` | the real-time renderer: per-branch growth (tip-first extension, side shoots, drooping with age, young-growth colour), the trunk climbing from the seed, wind sway, the seed and sprout, Santa's team (animated parts, posed along the flight path with yaw, pitch and banking, sharing the depth buffer with the tree), the sparkle trail, presents falling from the sleigh, the star carried in and set on the top, the camera pull-back as the tree grows, Y-axis rotation, camera tilt, perspective projection onto a monospaced grid, a depth buffer, Lambert and specular lighting with silhouette shading, brightness-to-glyph ramps (`. : + x * #` for needles, `. o O @` for ornaments), soft glow around emissive characters, reflections of the lights in the snow, falling snow, the star's particle burst, and the glowing heading |
| `docs/app.js` | the sequence, resizing, replay, and automatic quality scaling (it draws fewer needles if a frame runs long) |

About 250,000–270,000 points are grown, transformed, depth-tested and shaded every frame. In testing that took about 13 ms a frame on desktop and 8 ms at phone size (60 fps). The grid adapts to the screen: about 100 rows tall, and on narrow screens the heading wraps onto two lines. With *reduce motion* turned on, the page shows one still frame of the finished scene.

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
