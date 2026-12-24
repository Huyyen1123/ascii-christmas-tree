# ASCII Christmas Tree

A rotating 3D Christmas tree drawn in coloured ASCII, for the terminal and the web. The tree grows in, and then the garland, ornaments, presents, twinkling lights and star appear. Snow falls the whole time, and **MERRY CHRISTMAS** shines above it.

It is built the same way as the [ASCII flower bouquet](https://github.com/Huyyen1123/ascii-flower-bouquet): a procedural 3D point cloud, perspective projection, a Z-buffer, Lambert and specular lighting, silhouette outlines, and ANSI true colour.

## Run it

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python3 main.py              # Ctrl+C to quit
```

Options: `--fps 60`, `--period 15` (seconds per turn), `--snow 170`, `--no-snow`, `--no-grow` (start fully decorated), `--no-banner`.

## Web version

```bash
python3 export_web.py                      # web/index.html (local)
python3 export_web.py --out docs/index.html  # the public site
```

The page holds every frame pre-rendered: the opening plays once (15 s) and is followed by a seamless 15 s loop, in which the rotation, the twinkling lights, the banner shimmer and the snow all repeat exactly. **Replay** plays the opening again. The site is static: GitHub Pages can serve `docs/`, and Vercel uses `vercel.json` (no build, output `docs`).

## The opening

| time | what happens |
|------|--------------|
| 0–1 s | snow settles on the ground, the trunk rises |
| 0.5–7.5 s | branches unfold tier by tier, bottom to top |
| 6.5–9 s | the gold garland winds up the tree |
| 7–10 s | ornaments pop on |
| 8.5–10.5 s | presents appear underneath |
| 9.5–11.5 s | the fairy lights switch on, bottom to top |
| 11.5 s | the star lights up |
| 12–14 s | MERRY CHRISTMAS appears letter by letter |

## Files

| file | contents |
|------|----------|
| `main.py` | terminal entry point, terminal setup/restore, animation loop |
| `tree.py` | the scene: tiered fir with scalloped, drooping branches and frosted tips, trunk, snowy ground, garland, ornaments, fairy lights, presents with ribbons and bows, and the star |
| `snow.py` | falling snow in world space, exactly loopable |
| `banner.py` | the block-letter MERRY CHRISTMAS banner, with snow caps and a gold shimmer |
| `renderer.py` | grow-in animation, rotation, projection, Z-buffer, lighting, glyph shading, ANSI output |
| `geometry.py` | point-cloud container and helpers |
| `export_web.py` | renders the opening and the loop into a self-contained web page |
| `web/template.html` | the page the frames are played in |
