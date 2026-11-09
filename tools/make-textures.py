#!/usr/bin/env python3
"""
Shrinks the Poly Haven CC0 textures in raw-assets/gfx/ph/ to what the page needs and writes
public/textures/ (JPEG) plus manifest.json with each diffuse map's average colour, so the game can
tint a photographic texture to the mood colour without it going too dark.
Needs Pillow:  python3 -m venv v && v/bin/pip install pillow && v/bin/python tools/make-textures.py
Downloads are listed in CREDITS.md; the raw files are git-ignored.
"""
import json
from pathlib import Path
from PIL import Image, ImageStat

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "raw-assets/gfx/ph"
OUT = ROOT / "public/textures"
# name: (diffuse size, normal size)
PLAN = {"forest_ground_04": (512, 512), "knotted_pine_bark": (256, 256), "bark_platanus": (256, 256), "forrest_ground_01": (512, 512)}

OUT.mkdir(parents=True, exist_ok=True)
manifest = {"note": "Poly Haven CC0 textures, shrunk by tools/make-textures.py", "textures": {}}
for name, (dsz, nsz) in PLAN.items():
    d = Image.open(SRC / f"{name}_diff_1k.jpg").convert("RGB").resize((dsz, dsz), Image.LANCZOS)
    n = Image.open(SRC / f"{name}_nor_1k.jpg").convert("RGB").resize((nsz, nsz), Image.LANCZOS)
    d.save(OUT / f"{name}_diff.jpg", quality=78, optimize=True)
    n.save(OUT / f"{name}_nor.jpg", quality=80, optimize=True)
    mean = [round(v / 255, 4) for v in ImageStat.Stat(d).mean]
    manifest["textures"][name] = {"diffuse": f"{name}_diff.jpg", "normal": f"{name}_nor.jpg", "mean": mean}
    print(name, mean, (OUT / f"{name}_diff.jpg").stat().st_size // 1024, "KB +", (OUT / f"{name}_nor.jpg").stat().st_size // 1024, "KB")
(OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
