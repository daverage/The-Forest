#!/usr/bin/env python3
"""
Turns the CC0 sound effects listed in tools/ambience-sources.json into game files:
public/audio/amb/*.ogg (Opus), *.mp4 (AAC fallback) and manifest.json.

  heartbeat-dry      a single "lub-dub" with a bright attack (OpenGameArt: Heartbeat, single sound)
  heartbeat-muffled  a low, close one, heard from inside the head (OpenGameArt: Heartbeat sounds)
  creak              a tree creaking (OpenGameArt: Tree Creaking)
  wind               a seamless wind loop made from two wind clips (OpenGameArt: Wind)
  forest-night       a seamless night-forest bed with insects (OpenGameArt: Forest Ambience)

Raw downloads go to raw-assets/ambience/ (git-ignored). The game falls back to its own
synthesised sounds for anything missing from the manifest.

    v/bin/python tools/make-ambience.py
"""
import json, subprocess, sys, zipfile
from pathlib import Path

import numpy as np
from scipy import signal

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw-assets/ambience"
OUT = ROOT / "public/audio/amb"
SR = 44100


def fetch() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    for s in json.loads((ROOT / "tools/ambience-sources.json").read_text())["sources"]:
        dest = RAW / s["file"]
        if not dest.exists():
            subprocess.run(["curl", "-sSL", "--fail", "-m", "120", "-o", str(dest), s["url"]], check=True)
    wind = RAW / "wind"
    if not wind.exists():
        with zipfile.ZipFile(RAW / "wind.zip") as z:
            z.extractall(wind)


def load(path: Path) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def fade(x: np.ndarray, fin: float, fout: float) -> np.ndarray:
    x = x.copy()
    a, b = int(fin * SR), int(fout * SR)
    if a:
        x[:a] *= np.linspace(0, 1, a)
    if b:
        x[-b:] *= np.linspace(1, 0, b)
    return x


def peak(x: np.ndarray, level: float) -> np.ndarray:
    return x / np.abs(x).max() * level


def crossfade_join(a: np.ndarray, b: np.ndarray, seconds: float) -> np.ndarray:
    n = int(seconds * SR)
    k = np.linspace(0, np.pi / 2, n)
    mid = a[-n:] * np.cos(k) + b[:n] * np.sin(k)
    return np.concatenate([a[:-n], mid, b[n:]])


def seamless(x: np.ndarray, seconds: float) -> np.ndarray:
    """Blend the tail onto the head so the end flows into the beginning when looped."""
    n = int(seconds * SR)
    k = np.linspace(0, np.pi / 2, n)
    head = x[:n] * np.sin(k) + x[-n:] * np.cos(k)
    return np.concatenate([head, x[n:-n]])


def encode(x: np.ndarray, stem: str, opus_kbps: int) -> None:
    wav = RAW / f"{stem}.wav"
    import wave

    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())
    base = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1"]
    subprocess.run(base + ["-c:a", "libopus", "-b:a", f"{opus_kbps}k", str(OUT / f"{stem}.ogg")], check=True)
    subprocess.run(base + ["-c:a", "aac", "-b:a", "64k", "-f", "mp4", str(OUT / f"{stem}.mp4")], check=True)


def main() -> None:
    fetch()
    OUT.mkdir(parents=True, exist_ok=True)
    made: dict[str, str] = {}

    single = load(RAW / "heartbeat_single.flac")
    encode(peak(fade(single[: int(0.95 * SR)], 0.002, 0.25), 0.85), "heartbeat-dry", 48)
    made["heartbeat-dry"] = "heartbeat-dry"

    slow = load(RAW / "heartbeat_slow_0.wav")
    muff = signal.sosfilt(signal.butter(3, 320, btype="low", fs=SR, output="sos"), slow[: int(0.62 * SR)])
    encode(peak(fade(muff, 0.004, 0.08), 0.85), "heartbeat-muffled", 48)
    made["heartbeat-muffled"] = "heartbeat-muffled"

    creak = load(RAW / "tree_creak_0.ogg")
    encode(peak(fade(creak, 0.02, 0.9), 0.8), "creak", 56)
    made["creak"] = "creak"

    a, b = load(RAW / "wind/wind/Wind.ogg"), load(RAW / "wind/wind/Wind2.ogg")
    loop = seamless(crossfade_join(a, b, 1.0), 1.0)
    encode(peak(loop, 0.5), "wind", 48)
    made["wind"] = "wind"

    night = seamless(load(RAW / "Forest_Ambience.mp3"), 0.6)
    encode(peak(night, 0.5), "forest-night", 40)
    made["forest-night"] = "forest-night"

    # Keep entries this script does not make (the owner-supplied woodland beds), so regenerating never drops them.
    kept = {}
    old = OUT / "manifest.json"
    if old.exists():
        kept = {k: v for k, v in json.loads(old.read_text()).get("files", {}).items() if k not in made}
    (OUT / "manifest.json").write_text(
        json.dumps(
            {
                "note": "CC0 sound effects from OpenGameArt, processed by tools/make-ambience.py (the woodland beds were supplied by the owner). Credits in CREDITS.md.",
                "formats": ["ogg", "mp4"],
                "files": {**made, **kept},
            },
            indent=2,
        )
        + "\n"
    )
    print("wrote", ", ".join(made), "to", OUT)


if __name__ == "__main__":
    main()
