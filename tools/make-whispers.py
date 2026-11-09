#!/usr/bin/env python3
"""
Placeholder whispered voice lines, made with eSpeak NG (no account, no network).

Each line in src/audio/voiceLines.json is spoken by three different eSpeak "whisper" voices,
stacked in near-unison so no single voice is identifiable (the GDD's genderless, echoey,
"from nowhere" whisper), lightly breathed, and written twice: a dry take and a wet take with a
slapback echo (about 100 ms) and a dark 3.5 s reverb tail. Output: Opus in OGG, with an AAC
fallback (audio-only MP4, .mp4: the same AAC as .m4a, and a type every static host serves) for older
iOS Safari, plus manifest.json, in public/audio/voices/.

This is a stand-in until real recordings exist (docs/voice-recording-kit.md). It is
deterministic. Needs: python3 -m venv v && v/bin/pip install numpy scipy espeakng-loader, and ffmpeg.

    v/bin/python tools/make-whispers.py            # all lines
    v/bin/python tools/make-whispers.py --spectrogram doubt-1-01   # also write a PNG to check it is a whisper
"""
import argparse, ctypes, json, subprocess, sys, tempfile, wave
from pathlib import Path

import numpy as np
from scipy import signal

import espeakng_loader

ROOT = Path(__file__).resolve().parent.parent
LINES = ROOT / "src/audio/voiceLines.json"
OUT = ROOT / "public/audio/voices"
SR = 44100
SPEAKER = "t"  # "t" for text-to-speech; real speakers get letters a, b, c ... (GDD naming)

# Three different whisper voices, so the stack sounds like several people, not one.
VOICES = [
    ("en-gb-x-rp+whisper", 105, 1.00),
    ("en-us+whisperf", 118, 0.85),
    ("en-029+whisper", 96, 0.75),
]

# --- eSpeak NG through its C library -----------------------------------------------------------
lib = ctypes.CDLL(espeakng_loader.get_library_path())
lib.espeak_Initialize.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_char_p, ctypes.c_int]
lib.espeak_Initialize.restype = ctypes.c_int
ES_RATE = lib.espeak_Initialize(1, 500, espeakng_loader.get_data_path().encode(), 0)  # 1 = retrieve samples
Callback = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.POINTER(ctypes.c_short), ctypes.c_int, ctypes.c_void_p)
_chunks: list = []


def _on_samples(wav, n, _events):
    if wav and n > 0:
        _chunks.append(np.ctypeslib.as_array(wav, shape=(n,)).copy())
    return 0


_cb = Callback(_on_samples)  # keep a reference alive
lib.espeak_SetSynthCallback(_cb)
lib.espeak_SetVoiceByName.argtypes = [ctypes.c_char_p]
lib.espeak_SetParameter.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_int]
lib.espeak_Synth.argtypes = [ctypes.c_char_p, ctypes.c_size_t, ctypes.c_uint, ctypes.c_int, ctypes.c_uint, ctypes.c_uint, ctypes.c_void_p, ctypes.c_void_p]


def speak(text: str, voice: str, wpm: int) -> np.ndarray:
    _chunks.clear()
    if lib.espeak_SetVoiceByName(voice.encode()) != 0:
        sys.exit(f"eSpeak voice not found: {voice}")
    lib.espeak_SetParameter(1, wpm, 0)  # espeakRATE
    data = text.encode("utf-8")
    lib.espeak_Synth(data, len(data) + 1, 0, 1, 0, 1, None, None)
    lib.espeak_Synchronize()
    pcm = np.concatenate(_chunks).astype(np.float64) / 32768.0
    return signal.resample_poly(pcm, SR, ES_RATE)


def trim(x: np.ndarray, floor: float = 0.01) -> np.ndarray:
    idx = np.flatnonzero(np.abs(x) > floor * np.abs(x).max())
    return x[idx[0] : idx[-1] + 1]


def devoice(x: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """
    Turn speech into a true whisper. eSpeak's whisper voice still keeps a trace of pitch, so
    keep only the spectral envelope (smoothed across frequency, which removes the harmonics)
    and re-excite it with noise. Words stay intelligible; the pitch, and so the sense of a
    male or female voice, is gone.
    """
    nper, hop = 1024, 256
    _, _, Z = signal.stft(x, SR, nperseg=nper, noverlap=nper - hop)
    mag = np.abs(Z)
    smooth = np.apply_along_axis(lambda col: np.convolve(col, np.ones(17) / 17, mode="same"), 0, mag)
    noise_phase = np.exp(1j * rng.uniform(0, 2 * np.pi, Z.shape))
    _, y = signal.istft(smooth * noise_phase, SR, nperseg=nper, noverlap=nper - hop)
    return y[: len(x)] * (np.abs(x).max() / max(1e-9, np.abs(y).max()))


def fit(x: np.ndarray, length: int) -> np.ndarray:
    """Stretch to a length (a small speed change also shifts the voice, which helps it sound like someone else)."""
    return signal.resample(x, length)


def whisper_stack(text: str, rng: np.random.Generator) -> np.ndarray:
    takes = [devoice(trim(speak(text, v, wpm)), rng) for v, wpm, _ in VOICES]
    target = int(np.median([len(t) for t in takes]))
    mix = np.zeros(target + int(0.06 * SR))
    for (_, _, gain), t in zip(VOICES, takes):
        t = fit(t, int(target * rng.uniform(0.95, 1.05)))
        offset = int(rng.uniform(0.0, 0.025) * SR)  # tens of ms apart: near-unison
        n = min(len(t), len(mix) - offset)
        mix[offset : offset + n] += t[:n] * gain
    # Band-limit like a close whisper, then add a little breath that follows the speech.
    sos = signal.butter(4, [140, 7500], btype="band", fs=SR, output="sos")
    mix = signal.sosfilt(sos, mix)
    env = signal.sosfilt(signal.butter(2, 12, btype="low", fs=SR, output="sos"), np.abs(mix))
    breath = signal.sosfilt(signal.butter(4, [2200, 6500], btype="band", fs=SR, output="sos"), rng.standard_normal(len(mix)))
    mix = mix + breath * env * 0.35
    mix = np.tanh(mix * 1.4 / max(1e-9, np.abs(mix).max()) * 1.0)  # soft limit
    return mix / np.abs(mix).max() * 0.7


def wet(dry: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """Slapback echo (about 100 ms) and a long, dark tail (GDD: wet version, filtered 200 Hz to 6 kHz)."""
    tail_len = int(3.5 * SR)
    t = np.arange(tail_len) / SR
    tail = rng.standard_normal(tail_len) * np.exp(-t / 0.9)
    tail = signal.sosfilt(signal.butter(2, 2800, btype="low", fs=SR, output="sos"), tail)
    ir = tail * 0.35
    ir[int(0.10 * SR)] += 0.45  # slapback
    ir[0] = 1.0
    out = signal.fftconvolve(dry, ir)
    sos = signal.butter(2, [200, 6000], btype="band", fs=SR, output="sos")
    out = 0.35 * np.pad(dry, (0, len(out) - len(dry))) + 0.9 * signal.sosfilt(sos, out)
    return out / np.abs(out).max() * 0.7


def pad(x: np.ndarray) -> np.ndarray:
    """0.5 s of silence at each end (GDD recording spec)."""
    z = np.zeros(int(0.5 * SR))
    return np.concatenate([z, x, z])


def write_wav(path: Path, x: np.ndarray) -> None:
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())


def encode(wav: Path, stem: str) -> None:
    ogg = OUT / f"{stem}.ogg"
    mp4 = OUT / f"{stem}.mp4"
    base = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1"]
    subprocess.run(base + ["-c:a", "libopus", "-b:a", "40k", str(ogg)], check=True)
    subprocess.run(base + ["-c:a", "aac", "-b:a", "56k", "-f", "mp4", str(mp4)], check=True)


def periodicity(x: np.ndarray) -> float:
    """How strongly voiced (pitched) the sound is, 0 to 1; a whisper has none."""
    best = 0.0
    seg = 2048
    for start in range(0, len(x) - seg, seg):
        s = x[start : start + seg]
        if np.abs(s).max() < 0.05 * np.abs(x).max():
            continue
        ac = signal.correlate(s, s, mode="full")[seg - 1 :]
        ac /= ac[0] + 1e-12
        lo, hi = int(SR / 400), int(SR / 70)  # 70 to 400 Hz fundamentals
        best = max(best, float(ac[lo:hi].max()))
    return best


def spectrogram_png(x: np.ndarray, path: Path, title: str) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    f, t, S = signal.spectrogram(x, SR, nperseg=1024, noverlap=768)
    plt.figure(figsize=(8, 3))
    plt.pcolormesh(t, f, 10 * np.log10(S + 1e-12), shading="auto", vmin=-110, vmax=-30)
    plt.ylim(0, 8000)
    plt.xlabel("seconds")
    plt.ylabel("Hz")
    plt.title(title)
    plt.tight_layout()
    plt.savefig(path, dpi=110)
    plt.close()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--spectrogram", help="line id to also write a spectrogram PNG for (into the temp dir)")
    ap.add_argument("--only", help="only this line id")
    args = ap.parse_args()

    lines = json.loads(LINES.read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {
        "note": "Placeholder whispers made with eSpeak NG (tools/make-whispers.py). Replace with real recordings.",
        "speaker": SPEAKER,
        "formats": ["ogg", "mp4"],
        "lines": {},
    }
    with tempfile.TemporaryDirectory() as tmp:
        for line in lines:
            if args.only and line["id"] != args.only:
                continue
            seed = sum(ord(c) for c in line["id"]) * 977
            rng = np.random.default_rng(seed)
            dry = pad(whisper_stack(line["text"], rng))
            wet_take = pad(wet(whisper_stack(line["text"], np.random.default_rng(seed)), rng))
            stem = f"voice-{SPEAKER}-{line['id']}"
            for suffix, audio in (("", dry), ("-wet", wet_take)):
                wav = Path(tmp) / f"{stem}{suffix}.wav"
                write_wav(wav, audio)
                encode(wav, f"{stem}{suffix}")
            manifest["lines"][line["id"]] = {"dry": stem, "wet": f"{stem}-wet"}
            print(f"{line['id']:<20} {len(dry) / SR:4.1f}s dry  periodicity {periodicity(dry):.2f}  {line['text']}")
            if args.spectrogram == line["id"]:
                png = Path(tmp) / f"{line['id']}.png"
                spectrogram_png(dry, png, f"{line['id']} (dry)")
                target = Path("/tmp") / f"{line['id']}.png"
                target.write_bytes(png.read_bytes())
                print("spectrogram:", target)
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"wrote {len(manifest['lines'])} lines to {OUT}")


if __name__ == "__main__":
    main()
