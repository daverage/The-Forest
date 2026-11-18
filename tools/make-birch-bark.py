#!/usr/bin/env python3
"""
Birch bark (there is no CC0 birch bark photo on Poly Haven or ambientCG): an off-white trunk texture made in code, with the fine grain
of a real pale bark photo (ambientCG CC0 Bark009) laid over it, so it reads as a photograph:
  - a cream-white base with soft grey-green mottling;
  - birch's dark horizontal lenticels (short dashes, thicker and darker here and there);
  - a few darker scars where branches fell (dark, roughly diamond-shaped).
Tiles in both directions. Writes raw-assets/gfx/ph/birch_bark_diff_1k.jpg and birch_bark_nor_1k.jpg (an OpenGL normal map from
the same height), which tools/make-textures.py then shrinks into public/textures/.
Also copies ambientCG Bark005 (smooth grey-green, for beech) into raw-assets/gfx/ph/ as beech_bark_*.
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
PH = ROOT / "raw-assets/gfx/ph"
ACG = ROOT / "raw-assets/gfx/acg"
N = 1024
rng = np.random.default_rng(11)


def tiling_noise(scale, octaves=4):
    """Smooth noise that wraps at the edges (blurred random field, wrap mode)."""
    out = np.zeros((N, N), np.float32)
    amp = 1.0
    for o in range(octaves):
        f = ndimage.gaussian_filter(rng.random((N, N)).astype(np.float32), scale / (2 ** o), mode="wrap")
        f = (f - f.min()) / (f.max() - f.min() + 1e-6)
        out += amp * f
        amp *= 0.5
    return (out - out.min()) / (out.max() - out.min())


height = np.ones((N, N), np.float32)
base = np.zeros((N, N, 3), np.float32)
mott = tiling_noise(40)
streak = ndimage.gaussian_filter(rng.random((N, N)).astype(np.float32), (2, 60), mode="wrap")  # faint horizontal banding
streak = (streak - streak.min()) / (streak.max() - streak.min())
cream = np.array([0.88, 0.86, 0.80])
grey_green = np.array([0.62, 0.64, 0.56])
k = np.clip(0.35 * mott + 0.25 * streak, 0, 1)[..., None]
base = cream * (1 - k) + grey_green * k

# Lenticels: thin dark horizontal dashes.
dark = np.zeros((N, N), np.float32)
for _ in range(900):
    x, y = rng.integers(N), rng.integers(N)
    length = int(8 + rng.random() ** 2 * 120)
    thick = 1 + int(rng.random() ** 3 * 5)
    strength = 0.35 + 0.6 * rng.random()
    for dy in range(thick):
        xs = (x + np.arange(length)) % N
        dark[(y + dy) % N, xs] = np.maximum(dark[(y + dy) % N, xs], strength * (1 - 0.6 * (np.arange(length) / length - 0.5) ** 2 * 4))
# Scars where branches fell: dark, roughly diamond-shaped.
patch_noise = tiling_noise(6, 3)
for _ in range(4):
    cx, cy = rng.integers(N), rng.integers(N)
    w, h = 30 + rng.integers(50), 25 + rng.integers(35)
    yy, xx = np.mgrid[-h:h, -w:w]
    ys = (cy + yy) % N
    xs = (cx + xx) % N
    # Wider than tall, ragged at the edge (noise eats into it), darker in the middle.
    blob = np.clip(1 - np.sqrt((xx / w) ** 2 + (yy / h) ** 2) - 0.45 * (patch_noise[ys, xs] - 0.5), 0, 1) ** 0.5
    dark[ys, xs] = np.maximum(dark[ys, xs], ndimage.gaussian_filter(blob, 2) * 0.85)
dark = ndimage.gaussian_filter(dark, 0.8, mode="wrap")
black = np.array([0.12, 0.11, 0.10])
rgb = base * (1 - dark[..., None]) + black * dark[..., None]
height -= dark * 0.6

# The fine grain of a real pale bark photo, at low contrast (luminance only).
photo = np.array(Image.open(ACG / "Bark009_1K-JPG/Bark009_1K-JPG_Color.jpg").convert("L").resize((N, N), Image.LANCZOS)).astype(np.float32) / 255
detail = photo - ndimage.gaussian_filter(photo, 8, mode="wrap")
rgb = rgb * (1 + 0.9 * detail[..., None])
height += detail * 0.5

Image.fromarray(np.clip(rgb * 255, 0, 255).astype(np.uint8)).save(PH / "birch_bark_diff_1k.jpg", quality=92)
# OpenGL normal map from the height.
gy, gx = np.gradient(ndimage.gaussian_filter(height, 1.0, mode="wrap"))
strength = 6.0
nrm = np.dstack([-gx * strength, gy * strength, np.ones_like(gx)])
nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
Image.fromarray(((nrm * 0.5 + 0.5) * 255).astype(np.uint8)).save(PH / "birch_bark_nor_1k.jpg", quality=92)

# Beech: ambientCG Bark005 (smooth grey-green), as it is.
src = ACG / "Bark005_1K-JPG"
Image.open(src / "Bark005_1K-JPG_Color.jpg").save(PH / "beech_bark_diff_1k.jpg", quality=92)
Image.open(src / "Bark005_1K-JPG_NormalGL.jpg").save(PH / "beech_bark_nor_1k.jpg", quality=92)
print("birch_bark and beech_bark written to", PH)
