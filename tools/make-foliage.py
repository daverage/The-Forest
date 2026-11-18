#!/usr/bin/env python3
"""
Foliage card textures for the forest, made from Poly Haven CC0 plant scans (diffuse + alpha, 1k) in raw-assets/gfx/ph/.
Poly Haven's sheets are cut-outs laid out for their own models (single twigs, leaves, fronds, tufts). This tool finds each
cut-out (connected pieces of the alpha mask) and assembles the cards the game draws on simple geometry:
  fir-branch, pine-branch: a branch spray pointing right from its base at the left edge (conifer crowns);
  leaf-clump: many single leaves scattered into a dense, ragged clump (oak, beech, birch crowns);
  shrub-clump: the same from shrub leaves (bushes);
  grass-tuft: a strip of grass tufts standing on the bottom edge (grass);
  fern-frond: one frond, base at the bottom (ferns).
Writes public/textures/foliage/<name>.webp (RGBA, alpha cut-out) and a manifest with each card's average colour.

    python3 tools/make-foliage.py --list     # numbered previews of every cut-out, to choose from (scratch output)
    python3 tools/make-foliage.py            # build the cards
"""
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "raw-assets/gfx/ph"
OUT = ROOT / "public/textures/foliage"
SOURCES = {
    "fir": "fir_tree_01_twig",
    "pine": "pine_tree_01_twig",
    "leaves": "tree_small_02_leaves",
    "grass": "grass_medium_01",
    "fern": "fern_02",
    "shrub": "shrub_03",
}


def load(stem):
    d = Image.open(SRC / f"{stem}_diff_1k.jpg").convert("RGB")
    a = Image.open(SRC / f"{stem}_alpha_1k.jpg").convert("L")
    rgba = d.copy()
    rgba.putalpha(a)
    return rgba


def pieces(img, min_area=600, join=3):
    """Every cut-out on a sheet: (bbox, area), largest first. `join` pixels of dilation keep a twig's needles together."""
    a = np.array(img.getchannel("A")) > 110
    lab, n = ndimage.label(ndimage.binary_dilation(a, iterations=join))
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        area = int((lab[sl] == i).sum())
        if area >= min_area:
            out.append(((sl[1].start, sl[0].start, sl[1].stop, sl[0].stop), area))
    return sorted(out, key=lambda p: -p[1])


def cut(img, box):
    """A cut-out: the box, keeping only its largest piece (scraps of other islands on the sheet are dropped)."""
    piece = img.crop(box)
    a = np.array(piece.getchannel("A")) > 60
    lab, n = ndimage.label(ndimage.binary_dilation(a, iterations=3))
    if n > 1:
        sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
        keep = lab == (int(np.argmax(sizes)) + 1)
        piece.putalpha(Image.fromarray((np.array(piece.getchannel("A")) * keep).astype(np.uint8)))
    return piece


def trimmed(piece, radius=5):
    """Remove thin bits (the square stem stubs on the scanned leaves) by opening the alpha mask."""
    a = np.array(piece.getchannel("A")) > 110
    keep = ndimage.binary_opening(a, structure=np.ones((radius * 2 + 1, radius * 2 + 1)))
    out = piece.copy()
    out.putalpha(Image.fromarray((np.array(piece.getchannel("A")) * ndimage.binary_dilation(keep, iterations=1)).astype(np.uint8)))
    return out


def greener(img, r=0.8, b=0.92):
    rgb = np.array(img.convert("RGB")).astype(np.float32) * np.array([r, 1.0, b])
    res = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    res.putalpha(img.getchannel("A"))
    return res


if "--list" in sys.argv:
    dest = Path(sys.argv[sys.argv.index("--list") + 1]) if len(sys.argv) > sys.argv.index("--list") + 1 else Path("/tmp")
    for key, stem in SOURCES.items():
        img = load(stem)
        bg = Image.new("RGB", img.size, (200, 60, 200))
        bg.paste(img, (0, 0), img)
        dr = ImageDraw.Draw(bg)
        for i, (box, area) in enumerate(pieces(img)[:40]):
            dr.rectangle(box, outline=(255, 255, 0), width=3)
            dr.text((box[0] + 4, box[1] + 4), str(i), fill=(255, 255, 255))
            print(key, i, box, area)
        bg.resize((512, 512)).save(dest / f"pieces-{key}.png")
    sys.exit(0)


def bleed(img):
    """Fill the colour of see-through pixels from their neighbours, so filtering never mixes in black at the cut-out's edge."""
    a = np.array(img.getchannel("A")).astype(np.float32) / 255
    rgb = np.array(img.convert("RGB")).astype(np.float32)
    w = ndimage.gaussian_filter(a, 6) + 1e-4
    blur = np.stack([ndimage.gaussian_filter(rgb[..., c] * a, 6) / w for c in range(3)], -1)
    out = np.where(a[..., None] > 0.5, rgb, blur)
    res = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    res.putalpha(img.getchannel("A"))
    return res


def shade(img, k):
    """Darken (k < 1) or lighten a sprite, keeping its alpha."""
    rgb = np.array(img.convert("RGB")).astype(np.float32) * k
    res = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    res.putalpha(img.getchannel("A"))
    return res


def paste(canvas, sprite, cx, cy, angle, scale):
    s = sprite.resize((max(1, int(sprite.width * scale)), max(1, int(sprite.height * scale))), Image.LANCZOS).rotate(angle, expand=True, resample=Image.BICUBIC)
    canvas.alpha_composite(s, (int(cx - s.width / 2), int(cy - s.height / 2)))


def upright_to_right(sprite):
    """Turn a sprite whose stem is at the bottom (tip up) so its stem is at the left (tip pointing right)."""
    return sprite.rotate(-90, expand=True)


def branch(sprites, w, h, rng, stem_color, count=16):
    """
    A conifer branch spray, pointing right from its base at the left edge: a stem, and many twigs along it sweeping forwards and
    outwards (alternately up and down), overlapping into a dense, ragged spray that narrows to the tip. Sprites point right.
    """
    c = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dr = ImageDraw.Draw(c)
    y = h / 2
    dr.line([(4, y), (w * 0.92, y + h * 0.02)], fill=stem_color, width=max(2, h // 45))
    for i in range(count):
        f = 0.08 + 0.84 * i / (count - 1)
        sp = sprites[int(rng.integers(len(sprites)))]
        side = 1 if i % 2 == 0 else -1
        size = h * (0.95 - 0.5 * f) * (0.8 + 0.3 * rng.random())
        scale = size / max(sp.width, sp.height)
        ang = side * (18 + 22 * rng.random())  # sweeping forwards and out from the stem
        cx = w * f + size * 0.38 * np.cos(np.radians(ang))
        cy = y - size * 0.38 * np.sin(np.radians(ang))
        paste(c, shade(sp, 0.78 + 0.32 * rng.random()), cx, cy, ang, scale)
    tip = sprites[0]
    paste(c, tip, w * 0.86, y, 0, (h * 0.5) / max(tip.width, tip.height))
    return c


def clump(leaves, size, count, rng, twig_color=None):
    """Leaves scattered densely into a ragged round clump (darker inside), with a few twigs: a piece of a leafy crown."""
    c = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    dr = ImageDraw.Draw(c)
    if twig_color:
        for _ in range(6):
            a = rng.random() * 6.283
            r = size * (0.25 + 0.2 * rng.random())
            dr.line([(size / 2, size / 2), (size / 2 + np.cos(a) * r, size / 2 + np.sin(a) * r)], fill=twig_color, width=3)
    for i in range(count):
        # Fill from the middle outwards, so the outer leaves (lighter, sunlit) lie on top of the inner (darker).
        t = i / count
        r = size * 0.42 * np.sqrt(t) * (0.7 + 0.3 * rng.random())
        a = rng.random() * 6.283
        sp = leaves[int(rng.integers(len(leaves)))]
        scale = (size * (0.16 + 0.08 * rng.random())) / max(sp.width, sp.height)
        paste(c, shade(sp, 0.62 + 0.45 * t + 0.1 * rng.random()), size / 2 + np.cos(a) * r, size / 2 + np.sin(a) * r, rng.random() * 360, scale)
    return c


def strip(tufts, w, h, rng, count=5, stretch=1.5):
    """
    Grass: a few scanned ground tufts (a little taller than scanned) of uneven heights, with gaps between, standing on the bottom
    edge and kept clear of the sides, so a card reads as a few clumps with a ragged top rather than a block.
    """
    c = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    for i in range(count):
        t = tufts[int(rng.integers(len(tufts)))]
        if rng.random() < 0.5:
            t = t.transpose(Image.FLIP_LEFT_RIGHT)
        height = h * (0.45 + 0.54 * rng.random())
        width = min(w * 0.34, t.width * (height / (t.height * stretch)))
        ts = shade(t, 0.8 + 0.3 * rng.random()).resize((max(1, int(width)), max(1, int(height))), Image.LANCZOS)
        cx = w * (0.14 + 0.72 * i / (count - 1)) + (rng.random() - 0.5) * w * 0.06
        c.alpha_composite(ts, (max(0, min(w - ts.width, int(cx - ts.width / 2))), h - ts.height))
    return c


def fronds(sprites, w, h):
    """Fern fronds side by side, each in its own column, base at the bottom: the game picks a column for each card."""
    c = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    col = w // len(sprites)
    for i, sp in enumerate(sprites):
        scale = min((h * 0.99) / sp.height, (col * 0.98) / sp.width)
        s = sp.resize((int(sp.width * scale), int(sp.height * scale)), Image.LANCZOS)
        c.alpha_composite(s, (int(col * (i + 0.5) - s.width / 2), h - s.height))
    return c


def small_pieces(img, region, lo, hi):
    """Separate cut-outs (no joining) inside `region` whose sides are between `lo` and `hi` pixels: single leaves."""
    a = np.array(img.getchannel("A")) > 110
    lab, n = ndimage.label(a)
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        x0, y0, x1, y1 = sl[1].start, sl[0].start, sl[1].stop, sl[0].stop
        if region[0] <= x0 and x1 <= region[2] and region[1] <= y0 and y1 <= region[3] and lo <= max(x1 - x0, y1 - y0) <= hi:
            piece = img.crop((x0, y0, x1, y1))
            mask = Image.fromarray(((lab[y0:y1, x0:x1] == i) * 255).astype(np.uint8))
            piece.putalpha(Image.fromarray(np.minimum(np.array(piece.getchannel("A")), np.array(mask))))
            out.append(piece)
    return out


def load_named(stem):
    return load(stem)


def flower_plant(heads, leaves, w, h, rng, stems=3, head_px=(58, 80), stem_color=(62, 84, 40, 255)):
    """
    One wildflower plant on a tall cell: a rosette of real leaves fanned from the bottom middle, slender curving stems, and a real
    flower head at the top of each (facing the viewer, a little tilted), at uneven heights.
    """
    c = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dr = ImageDraw.Draw(c)
    base = (w / 2, h - 4)
    tops = []
    for i in range(stems):
        tx = w * (0.5 + (i - (stems - 1) / 2) * 0.26) + (rng.random() - 0.5) * w * 0.1
        ty = h * (0.08 + 0.32 * rng.random())
        tops.append((tx, ty))
        # A gentle curve: through a point off to one side, drawn as short segments, thinning towards the top.
        mx = (base[0] + tx) / 2 + (rng.random() - 0.5) * w * 0.25
        my = (base[1] + ty) / 2
        pts = [((1 - t) ** 2 * base[0] + 2 * (1 - t) * t * mx + t * t * tx, (1 - t) ** 2 * base[1] + 2 * (1 - t) * t * my + t * t * ty) for t in np.linspace(0, 1, 24)]
        for k in range(len(pts) - 1):
            dr.line([pts[k], pts[k + 1]], fill=stem_color, width=max(2, int(5 - 3 * k / len(pts))))
    for k in range(5):
        lf = leaves[int(rng.integers(len(leaves)))]
        lf = lf.rotate(90, expand=True) if lf.width > lf.height else lf  # stand each leaf up
        size = h * (0.22 + 0.12 * rng.random())
        scale = size / max(lf.width, lf.height)
        ang = (k - 2) * 24 + (rng.random() - 0.5) * 12
        s = shade(lf, 0.75 + 0.3 * rng.random()).resize((max(1, int(lf.width * scale)), max(1, int(lf.height * scale))), Image.LANCZOS)
        s = s.rotate(-ang, expand=True, resample=Image.BICUBIC)
        c.alpha_composite(s, (int(base[0] - s.width / 2 + np.sin(np.radians(ang)) * size * 0.35), int(base[1] - s.height + 6)))
    for (tx, ty) in tops:
        hd = heads[int(rng.integers(len(heads)))]
        px = head_px[0] + (head_px[1] - head_px[0]) * rng.random()
        scale = px / max(hd.width, hd.height)
        s = hd.resize((max(1, int(hd.width * scale)), max(1, int(hd.height * scale))), Image.LANCZOS).rotate((rng.random() - 0.5) * 30, expand=True, resample=Image.BICUBIC)
        c.alpha_composite(s, (int(tx - s.width / 2), int(ty - s.height / 2)))
    return c


OUT.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(7)
fir = load(SOURCES["fir"])
pine = load(SOURCES["pine"])
leaves = load(SOURCES["leaves"])
grass = load(SOURCES["grass"])
fern = load(SOURCES["fern"])
shrub = load(SOURCES["shrub"])
cards = {
    "fir-branch": branch([upright_to_right(cut(fir, b)) for b in [(310, 406, 663, 797), (647, 460, 983, 853), (665, 38, 963, 381), (191, 45, 442, 322)]], 512, 256, rng, (74, 56, 40, 255)),
    "pine-branch": branch([cut(pine, (664, 347, 962, 533)), upright_to_right(cut(pine, (15, 30, 195, 455)))], 512, 256, rng, (80, 62, 44, 255), count=14),
    "leaf-clump": clump([trimmed(p, 11) for p in small_pieces(leaves, (0, 0, 720, 1024), 60, 260)], 512, 150, rng, (70, 58, 40, 255)),
    "shrub-clump": clump([greener(cut(shrub, b)) for b in [(29, 316, 321, 666), (486, 615, 770, 958), (52, 39, 273, 305), (322, 121, 530, 364), (48, 688, 251, 926), (429, 386, 621, 608), (304, 638, 413, 785)]], 512, 110, rng),
    "grass-tuft": strip([cut(grass, b) for b in [(587, 772, 939, 1000), (198, 757, 561, 925), (242, 908, 514, 1000), (30, 889, 209, 1000)]], 512, 256, rng),
    "fern-fronds": fronds([cut(fern, b) for b in [(88, 111, 244, 974), (318, 22, 469, 785), (728, 109, 860, 920), (517, 24, 677, 515)]], 512, 512),
}
# Wildflowers: one atlas of eight plants (cells side by side), from Poly Haven CC0 flower scans. The game picks a cell per flower.
dand = load_named("dandelion_01")
cel = load_named("celandine_01")
peri = load_named("periwinkle_plant")
urs = load_named("flower_ursinia")
gaz = load_named("flower_gazania")
emp = load_named("flower_empodium")
dand_heads = [cut(dand, (591, 20, 807, 263)), cut(dand, (823, 18, 1024, 251))]
dand_leaves = [cut(dand, (199, 187, 413, 818)), cut(dand, (15, 230, 186, 930))]
cel_heads = [cut(cel, (289, 757, 419, 894)), cut(cel, (67, 845, 194, 980)), cut(cel, (467, 834, 577, 949))]
peri_heads = [cut(peri, (294, 250, 540, 501)), cut(peri, (814, 611, 991, 792))]
peri_leaves = [cut(peri, (759, 146, 986, 267)), cut(peri, (584, 271, 777, 372)), cut(peri, (432, 143, 624, 241))]
urs_heads = [cut(urs, (483, 231, 798, 499))]
gaz_heads = [cut(gaz, (19, 675, 352, 1003)), cut(gaz, (396, 745, 647, 999))]
gaz_leaves = [cut(gaz, (665, 699, 971, 856)), cut(gaz, (695, 522, 1024, 627))]
emp_heads = [cut(emp, (594, 525, 775, 718)), cut(emp, (599, 767, 774, 960))]
CELL_W, CELL_H = 256, 512
plants = [
    flower_plant(dand_heads, dand_leaves, CELL_W, CELL_H, rng, 2, (70, 92)),
    flower_plant(cel_heads, dand_leaves, CELL_W, CELL_H, rng, 4, (40, 56)),
    flower_plant(peri_heads, peri_leaves, CELL_W, CELL_H, rng, 3, (56, 74)),
    flower_plant(urs_heads, gaz_leaves, CELL_W, CELL_H, rng, 2, (78, 96)),
    flower_plant(gaz_heads, gaz_leaves, CELL_W, CELL_H, rng, 2, (80, 100)),
    flower_plant(emp_heads, dand_leaves, CELL_W, CELL_H, rng, 3, (46, 62)),
    flower_plant(dand_heads, dand_leaves, CELL_W, CELL_H, rng, 3, (56, 72)),
    flower_plant(peri_heads, peri_leaves, CELL_W, CELL_H, rng, 2, (60, 78)),
]
atlas = Image.new("RGBA", (CELL_W * len(plants), CELL_H), (0, 0, 0, 0))
for i, plant in enumerate(plants):
    atlas.alpha_composite(plant, (i * CELL_W, 0))
cards["wildflowers"] = atlas

manifest = {"note": "Foliage cards made by tools/make-foliage.py from Poly Haven CC0 scans (fir_tree_01, pine_tree_01, tree_small_02, grass_medium_01, fern_02, shrub_03; wildflowers from dandelion_01, celandine_01, periwinkle_plant, flower_ursinia, flower_gazania, flower_empodium)", "cards": {}}
for name, img in cards.items():
    img = bleed(img)
    img.save(OUT / f"{name}.webp", quality=86, method=6)
    a = np.array(img.getchannel("A")) > 128
    mean = (np.array(img.convert("RGB"))[a].mean(axis=0) / 255).round(4).tolist() if a.any() else [0.5, 0.5, 0.5]
    manifest["cards"][name] = {"file": f"{name}.webp", "mean": mean, "size": [img.width, img.height]}
    if name == "wildflowers":
        manifest["cards"][name]["cells"] = len(plants)
    print(name, img.size, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")
(OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
# The game reads the cards' average colours at build time (to keep each plant's tuned colour as its average).
(ROOT / "src/visual/foliageCards.json").write_text(json.dumps(manifest, indent=2) + "\n")
