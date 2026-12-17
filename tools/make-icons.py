"""Draws the icon (spruces parting around a warm light) as public/icons/icon.svg and renders the PNG sizes.

Run: python3 tools/make-icons.py   (needs `rsvg-convert`, or `magick` as a fallback)
The artwork is full-bleed with the light and path inside the central 80%, so icon-512 also serves as the maskable icon.
"""
import shutil
import subprocess
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "public" / "icons"


def spruce(cx: float, top: float, base: float, half: float, tiers: int = 5) -> str:
    """One spruce: tiers with drooping, slightly curved boughs."""
    h = base - top
    right = []
    for i in range(1, tiers + 1):
        y = top + h * (i / tiers) ** 0.92
        w = half * (i / tiers) ** 0.85
        tuck = w * 0.50
        right.append((w, y, tuck, y - h * 0.035))
    d = f"M{cx:.1f} {top:.1f}"
    px, py = 0.0, top
    for w, y, tx, ty in right:
        d += f"Q{cx + px + (w - px) * 0.35:.1f} {py + (y - py) * 0.72:.1f} {cx + w:.1f} {y:.1f}L{cx + tx:.1f} {ty:.1f}"
        px, py = tx, ty
    d += f"L{cx - px:.1f} {py:.1f}"
    for i in range(len(right) - 1, -1, -1):
        w, y, tx, ty = right[i]
        nx, ny = (right[i - 1][2], right[i - 1][3]) if i else (0.0, top)
        d += f"L{cx - w:.1f} {y:.1f}Q{cx - nx - (w - nx) * 0.35:.1f} {ny + (y - ny) * 0.72:.1f} {cx - nx:.1f} {ny:.1f}"
    return d + "Z"


far = [(150, 150, 345, 52), (206, 196, 342, 36), (312, 186, 342, 38), (366, 140, 345, 54)]
mid = [(98, 84, 384, 84), (414, 72, 384, 86)]
near = [(8, -30, 452, 142), (504, -44, 452, 142)]
layer = lambda trees, fill: f'<path fill="{fill}" d="{"".join(spruce(*t) for t in trees)}"/>'

svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16302f"/><stop offset=".68" stop-color="#4f7770"/></linearGradient>
<radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="256" cy="300" r="230"><stop offset="0" stop-color="#ffe9b8"/><stop offset=".2" stop-color="#ffcf7d" stop-opacity=".9"/><stop offset=".55" stop-color="#e8a552" stop-opacity=".35"/><stop offset="1" stop-color="#e8a552" stop-opacity="0"/></radialGradient>
<linearGradient id="path" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe3a6"/><stop offset="1" stop-color="#b9773a"/></linearGradient>
</defs>
<rect width="512" height="512" fill="url(#sky)"/>
{layer(far, "#36594f")}
<rect width="512" height="512" fill="url(#glow)"/>
<circle cx="256" cy="286" r="46" fill="#fff3d3"/>
{layer(mid, "#1b3a33")}
<path fill="#0d1c1a" d="M0 350Q128 326 256 332T512 350V512H0Z"/>
<path fill="url(#path)" d="M244 331H268C276 362 238 384 262 418C282 446 330 474 352 512H160C168 474 196 452 206 424C218 390 248 366 244 331Z"/>
{layer(near, "#0a1715")}
</svg>
"""
OUT.mkdir(parents=True, exist_ok=True)
source = OUT / "icon.svg"
source.write_text(svg)
for name, size in {"icon-512": 512, "icon-192": 192, "apple-touch-icon": 180, "favicon-32": 32}.items():
    target = OUT / f"{name}.png"
    if shutil.which("rsvg-convert"):
        subprocess.run(["rsvg-convert", "-w", str(size), "-h", str(size), str(source), "-o", str(target)], check=True)
    else:
        subprocess.run(["magick", "-background", "none", "-density", "288", str(source), "-resize", f"{size}x{size}", "-strip", str(target)], check=True)
