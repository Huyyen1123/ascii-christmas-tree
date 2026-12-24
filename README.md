# ASCII Christmas Tree

A rotating 3D Christmas tree drawn in coloured ASCII, for the terminal and the web. It's a full, layered fir with red, gold and white ornaments, draped gold garlands and warm twinkle lights, topped by a glowing gold star, with wrapped presents on a snowy mound. Snow falls the whole time. The web page frames it with **✳ MERRY CHRISTMAS ✳** and *Wishing you a little magic this Christmas.*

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
| 0–1 s | snow settles, the trunk rises |
| 0.4–7 s | branches unfold whorl by whorl, bottom to top |
| 6.6–9 s | gold garlands drape round the tree |
| 7–10 s | ornaments pop on |
| 8.4–10.4 s | presents appear underneath |
| 9.4–11.2 s | the twinkle lights switch on |
| 11.3 s | the star lights up |
| 12–13.4 s | the title and greeting fade in (web; the terminal draws a block-letter banner) |

## How it looks the way it does

- **Layered fir:** the tree is grown from 34 whorls of branch sprays that rise a little and then droop. Within each of seven layers the lowest branches reach furthest, which gives the stepped silhouette, and the hanging edges of each spray sit in shadow.
- **Decorations** are placed on real branch tips: ornaments hang just below them, the garlands follow the measured outline of the foliage and sag between branches, and the lights sit just outside the needles.
- **Glow:** lights and the star ignore the lighting, bleed a little colour onto nearby needles, and the star throws a soft gold halo into the dark. The star always faces the viewer while the tree turns.

## Files

| file | contents |
|------|----------|
| `main.py` | terminal entry point, terminal setup/restore, animation loop |
| `tree.py` | the scene: the layered fir, trunk, snow mound, garlands, ornaments, lights, star and presents |
| `snow.py` | falling snow in world space, exactly loopable |
| `banner.py` | the terminal's block-letter MERRY CHRISTMAS banner, with snow caps and a gold shimmer |
| `renderer.py` | grow-in animation, rotation, projection, Z-buffer, lighting, glyph shading, light glow and star halo, ANSI output |
| `geometry.py` | point-cloud container and helpers |
| `export_web.py` | renders the opening and the loop into a self-contained web page |
| `web/template.html` | the page the frames are played in |
