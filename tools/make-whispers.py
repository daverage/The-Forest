#!/usr/bin/env python3
"""
Placeholder whispered voice lines, made with eSpeak NG (no account, no network).

Each line in src/audio/voiceLines.json is spoken by three different eSpeak "whisper" voices,
stacked in near-unison so no single voice is identifiable (the GDD's genderless, echoey,
"from nowhere" whisper), lightly breathed, and written twice: a dry take and a wet take with a
pure echo-and-reverb return (three echoes and a dark 4.5 s tail) that the game mixes under it. Output: Opus in OGG, with an AAC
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
PEAK = 0.5  # peak level of every file: several layer at once, so leave headroom
ENGINE = "espeak"  # set by --engine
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


# --- Kokoro (82M-parameter neural voice, Apache-2.0) through ONNX Runtime ------------------------
KOKORO_DIR = Path(__import__("os").environ.get("KOKORO_DIR", "/tmp/tts/models"))
KOKORO_VOICES = [("af_nicole", 0.82, 1.00), ("bf_emma", 0.80, 0.85), ("am_puck", 0.84, 0.75)]  # (voice, speed, gain)
_kokoro: dict = {}


def kokoro_speak(text: str, voice: str, speed: float) -> np.ndarray:
    if not _kokoro:
        import onnxruntime as ort
        from kokoro_onnx.tokenizer import Tokenizer

        _kokoro["sess"] = ort.InferenceSession(str(KOKORO_DIR / "model_quantized.onnx"))
        _kokoro["tok"] = Tokenizer()
    tok = _kokoro["tok"]
    ids = tok.tokenize(tok.phonemize(text, "en-us"))[:509]
    style = np.fromfile(KOKORO_DIR / f"{voice}.bin", dtype=np.float32).reshape(-1, 1, 256)[len(ids)]
    out = _kokoro["sess"].run(None, {"input_ids": np.array([[0, *ids, 0]], dtype=np.int64), "style": style, "speed": np.array([speed], dtype=np.float32)})[0]
    return signal.resample_poly(out.reshape(-1).astype(np.float64), SR, 24000)


def trim(x: np.ndarray, floor: float = 0.01) -> np.ndarray:
    idx = np.flatnonzero(np.abs(x) > floor * np.abs(x).max())
    return x[idx[0] : idx[-1] + 1]


def devoice(x: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """
    Turn speech into a true whisper. eSpeak's whisper voice still keeps a trace of pitch, so
    keep only the spectral envelope (smoothed across frequency, which removes the harmonics)
    and use it to shape real white noise (a noise vocoder). Shaping real noise, rather than
    giving the speech random phases, avoids the rough, buzzing, distorted sound that
    random-phase resynthesis makes. Words stay intelligible; the pitch is gone.
    """
    nper, hop = 1024, 256
    kernel = np.ones(17) / 17
    _, _, Z = signal.stft(x, SR, nperseg=nper, noverlap=nper - hop)
    env = np.apply_along_axis(lambda col: np.convolve(col, kernel, mode="same"), 0, np.abs(Z))
    noise = rng.standard_normal(len(x))
    _, _, N = signal.stft(noise, SR, nperseg=nper, noverlap=nper - hop)
    n_env = np.apply_along_axis(lambda col: np.convolve(col, kernel, mode="same"), 0, np.abs(N)) + 1e-9
    _, y = signal.istft(N * (env / n_env), SR, nperseg=nper, noverlap=nper - hop)
    y = y[: len(x)]
    return y * (np.abs(x).max() / max(1e-9, np.abs(y).max()))


def fit(x: np.ndarray, length: int) -> np.ndarray:
    """Stretch to a length (a small speed change also shifts the voice, which helps it sound like someone else)."""
    return signal.resample(x, length)


def whisper_stack(text: str, rng: np.random.Generator) -> np.ndarray:
    if ENGINE == "kokoro":
        voices = KOKORO_VOICES
        takes = [devoice(trim(kokoro_speak(text, v, sp)), rng) for v, sp, _ in voices]
    else:
        voices = VOICES
        takes = [devoice(trim(speak(text, v, wpm)), rng) for v, wpm, _ in voices]
    target = int(np.median([len(t) for t in takes]))
    mix = np.zeros(target + int(0.06 * SR))
    for (_, _, gain), t in zip(voices, takes):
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
    return mix / np.abs(mix).max() * PEAK  # no saturation: it was the distortion


def wet(dry: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """
    The echo and reverb return for a line, with no direct sound in it: three spaced echoes that
    darken as they go, and a long dark reverb tail (GDD: 200 Hz to 6 kHz, like a tunnel or a
    stairwell). The game plays it under the dry take and sets how much of it you hear from how
    far away the voice is and how distressed the player is, so a voice is never "abrupt and gone".
    """
    tail_len = int(4.5 * SR)
    t = np.arange(tail_len) / SR
    tail = rng.standard_normal(tail_len) * np.exp(-t / 1.25)
    tail = signal.sosfilt(signal.butter(2, 2400, btype="low", fs=SR, output="sos"), tail)
    ir = np.zeros(tail_len)
    ir[int(0.05 * SR) :] += tail[: tail_len - int(0.05 * SR)] * 0.45  # a short pre-delay, then the tail
    for delay, gain, cutoff in ((0.11, 0.55, 5000), (0.27, 0.38, 3200), (0.52, 0.26, 2200)):
        tap = np.zeros(tail_len)
        tap[int(delay * SR)] = gain
        ir += signal.sosfilt(signal.butter(2, cutoff, btype="low", fs=SR, output="sos"), tap)
    out = signal.fftconvolve(dry, ir)
    out = signal.sosfilt(signal.butter(2, [200, 6000], btype="band", fs=SR, output="sos"), out)
    n = int(0.5 * SR)
    out[-n:] *= np.linspace(1, 0, n)  # end on silence, never mid-tail
    return out / np.abs(out).max() * PEAK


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
    ap.add_argument("--engine", choices=["espeak", "kokoro"], default="kokoro")
    args = ap.parse_args()
    global ENGINE
    ENGINE = args.engine

    lines = json.loads(LINES.read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {
        "note": f"Placeholder whispers made with {'Kokoro' if ENGINE == 'kokoro' else 'eSpeak NG'} (tools/make-whispers.py). Replace with real recordings.",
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
