# ASCII Christmas Tree

A rotating 3D Christmas tree drawn in coloured ASCII, for the terminal and the web, in the style of the giant Rockefeller Center tree. It's a tall Norway spruce covered in thousands of multicoloured lights, with a spiky crystal star on top. The tree grows in, the lights sweep on from the bottom up like a tree-lighting ceremony, and the star bursts on. Snow falls the whole time, and **MERRY CHRISTMAS** shines above it.

It is built the same way as the [ASCII flower bouquet](https://github.com/Huyyen1123/ascii-flower-bouquet): a procedural 3D point cloud, perspective projection, a Z-buffer, Lambert and specular lighting, silhouette outlines, and ANSI true colour.

## Run it

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python3 main.py              # Ctrl+C to quit
```

Options: `--fps 60`, `--period 15` (seconds per turn), `--snow 170`, `--no-snow`, `--no-grow` (start fully lit), `--no-banner`.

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
| 0.4–7 s | branches unfold whorl by whorl, bottom to top |
| 7–11.2 s | the lighting: about 3,400 lights switch on in a spiral sweep up the tree |
| 11.3 s | the star bursts on |
| 12–14 s | MERRY CHRISTMAS appears letter by letter |

## How it looks the way it does

- **Natural spruce shape:** the tree is grown from 30 whorls of branch sprays. Each spray rises a little and then droops, with lower sides and some randomness in length, so the outline is ragged like a real spruce, not a stack of cones.
- **Lights:** most burn steady with a faint shimmer, and one in five twinkles. They're emissive (lighting doesn't dim them) and bleed a little colour onto the needles around them.
- **The star:** a filled five-point star inside 24 sharp spikes, each drawn with the glyph that matches its direction (`- / | \`). It always faces the viewer while the tree turns, and throws a soft halo into the dark.

## Files

| file | contents |
|------|----------|
| `main.py` | terminal entry point, terminal setup/restore, animation loop |
| `tree.py` | the scene: the spruce (whorls of drooping branch sprays), trunk, snowy ground, the lights and the crystal star |
| `snow.py` | falling snow in world space, exactly loopable |
| `banner.py` | the block-letter MERRY CHRISTMAS banner, with snow caps and a gold shimmer |
| `renderer.py` | grow-in animation, rotation, projection, Z-buffer, lighting, glyph shading, light glow and star halo, ANSI output |
| `geometry.py` | point-cloud container and helpers |
| `export_web.py` | renders the opening and the loop into a self-contained web page |
| `web/template.html` | the page the frames are played in |
