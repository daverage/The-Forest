#!/usr/bin/env python3
"""
Shrinks CC0 textures in raw-assets/gfx/ to what the page needs and writes
public/textures/ (JPEG) plus manifest.json with each diffuse map's average colour, so the game can
tint a photographic texture to the mood colour without it going too dark.
Needs Pillow:  python3 -m venv v && v/bin/pip install pillow && v/bin/python tools/make-textures.py
Downloads are listed in CREDITS.md; the raw files are git-ignored.
"""
import json
import argparse
from pathlib import Path
from PIL import Image, ImageStat

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "raw-assets/gfx/ph"
OUT = ROOT / "public/textures"
# name: (diffuse size, normal size)
PLAN = {"forest_ground_04": (512, 512), "knotted_pine_bark": (256, 256), "forrest_ground_01": (512, 512),
        # Explore's things to find (2026-11-12): weathered wood, a dressed-stone wall, natural mossy rock.
        "planks_brown_10": (512, 256), "old_stone_wall": (512, 256), "mossy_rock": (512, 256),
        # Photo-scanned rocks, stumps, a fallen trunk and dry branches (2026-11-13; their shapes are made by tools/make-scans.mjs).
        "rock_moss_set_01": (512, 256), "rock_moss_set_02": (512, 256), "tree_stump_01": (512, 256), "tree_stump_02": (512, 256),
        "dead_tree_trunk": (512, 256), "dry_branches_medium_01": (256, 128),
        # Birch (made by tools/make-birch-bark.py over ambientCG Bark009's grain) and beech (ambientCG Bark005), 2026-11-13.
        "birch_bark": (1024, 512), "beech_bark": (1024, 512)}
PLAN.update({"forest_leaves_02": (1024, 512), "grass004": (1024, 512)})
# ambientCG's colour and OpenGL normal names differ from the Poly Haven convention.
SOURCES = {"grass004": (ROOT / "raw-assets/gfx/grass004/Grass004_1K-JPG_Color.jpg",
                        ROOT / "raw-assets/gfx/grass004/Grass004_1K-JPG_NormalGL.jpg")}
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--only", nargs="+", choices=PLAN, help="Regenerate only these surfaces")
args = parser.parse_args()

OUT.mkdir(parents=True, exist_ok=True)
old = OUT / "manifest.json"
manifest = json.loads(old.read_text()) if old.exists() else {"note": "Poly Haven CC0 textures, shrunk by tools/make-textures.py", "textures": {}}
manifest["note"] = "CC0 textures from Poly Haven and ambientCG, compressed by tools/make-textures.py; sources in CREDITS.md"
for name, (dsz, nsz) in PLAN.items():
    if args.only and name not in args.only:
        continue
    diffuse_src, normal_src = SOURCES.get(name, (SRC / f"{name}_diff_1k.jpg", SRC / f"{name}_nor_1k.jpg"))
    if not diffuse_src.exists():
        # The raw download is not on this machine: keep the shrunk copy already in public/textures/ and its manifest entry.
        print(name, "kept (no raw download here)")
        continue
    d = Image.open(diffuse_src).convert("RGB").resize((dsz, dsz), Image.LANCZOS)
    n = Image.open(normal_src).convert("RGB").resize((nsz, nsz), Image.LANCZOS)
    d.save(OUT / f"{name}_diff.jpg", quality=78, optimize=True)
    n.save(OUT / f"{name}_nor.jpg", quality=80, optimize=True)
    mean = [round(v / 255, 4) for v in ImageStat.Stat(d).mean]
    manifest["textures"][name] = {"diffuse": f"{name}_diff.jpg", "normal": f"{name}_nor.jpg", "mean": mean}
    print(name, mean, (OUT / f"{name}_diff.jpg").stat().st_size // 1024, "KB +", (OUT / f"{name}_nor.jpg").stat().st_size // 1024, "KB")
(OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
