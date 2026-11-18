#!/usr/bin/env python3
"""
Placeholder whispered voice lines, made offline with Kokoro or eSpeak NG.

With Kokoro (the default), each line in src/audio/voiceLines.json is spoken by ONE of eight British
voices (chosen per line, so the voices differ from line to line), then turned into a real whisper with the
WORLD vocoder: the speech is analysed into its vocal-tract envelope and resynthesised with no pitch at all,
so every frame is breath shaped by the mouth, with formants raised a little and the low end thinned, as in
real whispering. (The older approach, three voices stacked in unison and de-voiced frame by frame with LPC,
left a quarter of the frames voiced and sounded like a distorted normal voice; it remains for --engine espeak.)
Each line is lightly breathed and written twice: a dry take and a wet take with a
pure echo-and-reverb return (three echoes and a dark 4.5 s tail) that the game mixes under it. Output: Opus in OGG, with an AAC
fallback (audio-only MP4, .mp4: the same AAC as .m4a, and a type every static host serves) for older
iOS Safari, plus manifest.json, in public/audio/voices/.

This is a stand-in until real recordings exist (docs/voice-recording-kit.md). It is
deterministic for a given engine/model. Needs numpy, scipy, espeakng-loader and ffmpeg;
Kokoro also needs kokoro-onnx, pyworld and model/voice files in KOKORO_DIR (see CLAUDE.md).

    npm run voices:setup                         # prepare _kokoro environment and models
    npm run voices:generate                      # regenerate the current runtime bank
    npm run voices:preview -- --only doubt-1-draft-01  # isolated local draft preview
"""
import argparse, ctypes, hashlib, importlib.metadata, json, re, shutil, subprocess, sys, tempfile, wave
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.linalg import solve_toeplitz
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.distance import cdist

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
KOKORO_DIR = Path(__import__("os").environ.get("KOKORO_DIR", str(ROOT / "_kokoro/models")))
# All British (en-gb). One voice type per line, so the whispers are many different people, not one chorus.
# (name, Kokoro voice, formant raise): whispered vowels sit a little higher than spoken ones. A whisper has no pitch, so age is
# heard in the formants (the length of the vocal tract): "young" is Alice with them raised much further, a younger person,
# not a child (no children's voices).
KOKORO_VOICES = [
    ("bf_emma", "bf_emma", 1.10), ("bm_george", "bm_george", 1.07), ("bf_isabella", "bf_isabella", 1.10),
    ("bm_lewis", "bm_lewis", 1.07), ("bf_alice", "bf_alice", 1.10), ("bm_daniel", "bm_daniel", 1.07),
    ("bf_lily", "bf_lily", 1.10), ("bm_fable", "bm_fable", 1.07), ("young", "bf_alice", 1.25),
]
VOICE_TYPES = {name: (kokoro, formant) for name, kokoro, formant in KOKORO_VOICES}
_kokoro: dict = {}


def kokoro_speak(text: str, voice: str, speed: float) -> np.ndarray:
    if not _kokoro:
        import onnxruntime as ort
        from kokoro_onnx.tokenizer import Tokenizer

        _kokoro["sess"] = ort.InferenceSession(str(KOKORO_DIR / "model_quantized.onnx"))
        _kokoro["tok"] = Tokenizer()
    tok = _kokoro["tok"]
    ids = tok.tokenize(tok.phonemize(text, "en-gb"))[:509]
    style = np.fromfile(KOKORO_DIR / f"{voice}.bin", dtype=np.float32).reshape(-1, 1, 256)[len(ids)]
    out = _kokoro["sess"].run(None, {"input_ids": np.array([[0, *ids, 0]], dtype=np.int64), "style": style, "speed": np.array([speed], dtype=np.float32)})[0]
    return signal.resample_poly(out.reshape(-1).astype(np.float64), SR, 24000)


def trim(x: np.ndarray, floor: float = 0.01) -> np.ndarray:
    idx = np.flatnonzero(np.abs(x) > floor * np.max(np.abs(x), initial=0))
    return x[idx[0] : idx[-1] + 1] if len(idx) else x.copy()


def peak_normalize(x: np.ndarray, level: float = PEAK) -> np.ndarray:
    peak = np.max(np.abs(x), initial=0)
    return x * (level / peak) if peak > 0 else x.copy()


def devoice(x: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """
    Replace voiced excitation with noise shaped by a short-time LPC vocal-tract model.
    LPC retains vowel resonances without the old 732 Hz frequency blur. A smooth voicing
    decision leaves unvoiced consonants (and native whispers) intact instead of vocoding
    them again. This is an offline approximation, not a substitute for recorded whispers.
    """
    if not np.any(x):
        return x.copy()
    length = len(x)
    nper, hop, order = 1024, 256, 48
    pitch_window = 2048
    x = np.pad(x, (0, max(0, pitch_window - length)))
    _, _, source = signal.stft(x, SR, nperseg=nper, noverlap=nper - hop)
    frames = np.fft.irfft(source, n=nper, axis=0)
    _, _, pitch_spectrum = signal.stft(x, SR, nperseg=pitch_window, noverlap=pitch_window - hop)
    pitch_frames = np.fft.irfft(pitch_spectrum, n=pitch_window, axis=0)
    ac = np.fft.irfft(np.abs(np.fft.rfft(pitch_frames, n=2 * pitch_window, axis=0)) ** 2, axis=0)
    # Correct the Hann window's attenuation at long lags, otherwise low voices look unvoiced.
    window = signal.get_window("hann", pitch_window)
    window_ac = signal.correlate(window, window, mode="full")[pitch_window - 1:]
    lags = slice(int(SR / 500), int(SR / 50))
    correction = window_ac[lags] / window_ac[0]
    periodic = np.max(ac[lags] / np.maximum(ac[0] * correction[:, None], 1e-20), axis=0)
    voiced = gaussian_filter1d(np.clip((periodic - 0.35) / 0.3, 0, 1), 1)

    # Pre-emphasis lets LPC describe higher formants as well as the loud low frequencies.
    frames = signal.lfilter([1, -0.95], [1], frames, axis=0)
    ac = np.fft.irfft(np.abs(np.fft.rfft(frames, n=2 * nper, axis=0)) ** 2, axis=0)
    ac[0] *= 1.001  # regularize the prediction solve, including nearly silent frames
    _, _, noise = signal.stft(rng.standard_normal(len(x)), SR, nperseg=nper, noverlap=nper - hop)
    converted = source.copy()
    deemphasis = np.abs(1 - 0.95 * np.exp(-2j * np.pi * np.arange(nper // 2 + 1) / nper))
    for col in range(source.shape[1]):
        if voiced[col] < 1e-3 or ac[0, col] < 1e-20:
            continue
        prediction = solve_toeplitz(ac[:order, col], -ac[1:order + 1, col])
        # Slight bandwidth expansion keeps narrow LPC resonances from ringing.
        coefficients = np.r_[1, prediction] * 0.99 ** np.arange(order + 1)
        envelope = 1 / np.maximum(np.abs(np.fft.rfft(coefficients, n=nper)) * deemphasis, 1e-8)
        shaped = noise[:, col] * envelope
        gain = np.sqrt(np.sum(np.abs(source[:, col]) ** 2) / max(np.sum(np.abs(shaped) ** 2), 1e-20))
        converted[:, col] = (1 - voiced[col]) * source[:, col] + voiced[col] * shaped * gain
    _, y = signal.istft(converted, SR, nperseg=nper, noverlap=nper - hop)
    return y[:length]


def fit(x: np.ndarray, length: int) -> np.ndarray:
    """Match the overall phrase duration before aligning its internal timing."""
    return signal.resample(x, length)


def align_take(x: np.ndarray, reference: np.ndarray) -> np.ndarray:
    """Align speech transitions with constrained DTW; never add random duration drift."""
    x = fit(x, len(reference))
    if len(x) < 1024 or not np.any(x) or not np.any(reference):
        return x

    def features(audio):
        f, times, spectrum = signal.stft(audio, SR, nperseg=1024, noverlap=583, nfft=2048)
        power = np.abs(spectrum) ** 2
        edges = np.geomspace(100, 7500, 17)
        bands = np.array([power[(f >= lo) & (f < hi)].mean(axis=0) for lo, hi in zip(edges[:-1], edges[1:])])
        bands = gaussian_filter1d(np.log(bands + max(power.max() * 1e-5, 1e-20)), 1, axis=1)
        # Remove each voice's average spectral colour; compare its changes over time.
        bands = (bands - bands.mean(axis=1, keepdims=True)) / np.maximum(bands.std(axis=1, keepdims=True), 0.5)
        return times * SR, bands.T

    times, ref_features = features(reference)
    _, take_features = features(x)
    costs = cdist(ref_features, take_features, metric="sqeuclidean")
    count = len(times)
    totals = np.full((count, count), np.inf)
    previous = np.zeros((count, count), dtype=np.uint8)
    totals[0, 0] = costs[0, 0]
    steps = ((1, 1), (1, 2), (2, 1))  # no stationary time or repeated audio samples
    radius = max(3, int(count * 0.12))
    for i in range(1, count):
        for j in range(max(1, i - radius), min(count, i + radius + 1)):
            choices = [totals[i - a, j - b] + costs[i, j] * (a + b) / 2
                       if i >= a and j >= b else np.inf for a, b in steps]
            step = int(np.argmin(choices))
            totals[i, j], previous[i, j] = choices[step], step
    i = j = count - 1
    path = [(i, j)]
    while i or j:
        a, b = steps[previous[i, j]]
        i, j = i - a, j - b
        path.append((i, j))
    path = np.array(path[::-1])
    ref_samples, take_samples = times[path[:, 0]], times[path[:, 1]]
    inside = (ref_samples > 0) & (ref_samples < len(x) - 1)
    _, frame_times, spectrum = signal.stft(x, SR, nperseg=1024, noverlap=768)
    frame_samples = frame_times * SR
    positions = np.interp(frame_samples, np.r_[0, ref_samples[inside], len(x) - 1],
                          np.r_[0, np.clip(take_samples[inside], 0, len(x) - 1), len(x) - 1])
    # Retiming magnitudes preserves the whisper's formant frequencies. Resampling the
    # waveform along the DTW path would shift them with every local speed change.
    magnitude = np.array([np.interp(positions, frame_samples, row) for row in np.abs(spectrum)])
    warped = magnitude * np.exp(1j * np.angle(spectrum))
    _, aligned = signal.istft(warped, SR, nperseg=1024, noverlap=768)
    return aligned[:len(reference)]


def assign_voices(line_ids: list[str]) -> dict[str, str]:
    """
    A Kokoro voice for every line: the same number of lines for each voice (give or take one), in an order
    shuffled by a hash of the id, so neighbouring lines in the bank are usually different people.
    """
    ordered = sorted(line_ids, key=lambda i: hashlib.sha256(i.encode()).hexdigest())
    return {line_id: KOKORO_VOICES[n % len(KOKORO_VOICES)][0] for n, line_id in enumerate(ordered)}


def world_whisper(x: np.ndarray, formant: float = 1.08) -> np.ndarray:
    """
    Speech to whisper with the WORLD vocoder: keep the spectral envelope (the shape of the mouth), drop the
    pitch entirely, and resynthesise from noise. Formants are raised slightly and the low end is thinned,
    which is what happens to the voice when someone really whispers.
    """
    import pyworld as pw

    x = np.ascontiguousarray(x, dtype=np.float64)
    if len(x) < SR // 20 or not np.any(x):
        return np.zeros(len(x))
    f0, t = pw.harvest(x, SR, f0_floor=60, f0_ceil=500, frame_period=5.0)
    envelope = pw.cheaptrick(x, f0, t, SR)
    freqs = np.linspace(0, SR / 2, envelope.shape[1])
    envelope = np.array([np.interp(freqs / formant, freqs, frame) for frame in envelope])
    y = pw.synthesize(np.zeros_like(f0), envelope, np.ones_like(envelope), SR, frame_period=5.0)
    y = signal.sosfilt(signal.butter(4, 320, btype="high", fs=SR, output="sos"), y)
    presence = signal.sosfilt(signal.butter(2, [1500, 6500], btype="band", fs=SR, output="sos"), y)
    return (y + 0.6 * presence)[:len(x)]


def kokoro_whisper(text: str, voice: str, rng: np.random.Generator) -> np.ndarray:
    kokoro, base = VOICE_TYPES.get(voice, (voice, 1.08))
    formant = base + rng.uniform(-0.02, 0.02)
    speed = rng.uniform(0.8, 0.92)  # whispering is slower and more careful than speaking
    take = trim(kokoro_speak(text, kokoro, speed))
    if not np.any(take):
        raise ValueError(f"TTS produced an empty or silent take for {text!r}")
    mix = trim(world_whisper(take, formant), 0.02)
    env = signal.sosfilt(signal.butter(2, 12, btype="low", fs=SR, output="sos"), np.abs(mix))
    breath = signal.sosfilt(signal.butter(4, [2200, 6500], btype="band", fs=SR, output="sos"), rng.standard_normal(len(mix)))
    return peak_normalize(mix + breath * env * 0.06)


def whisper_stack(text: str, rng: np.random.Generator, voice: str | None = None) -> np.ndarray:
    if ENGINE == "kokoro":
        return kokoro_whisper(text, voice or KOKORO_VOICES[0][0], rng)
    voices = VOICES
    takes = [trim(speak(text, v, wpm)) for v, wpm, _ in voices]
    if any(not np.any(t) for t in takes):
        raise ValueError(f"TTS produced an empty or silent take for {text!r}")
    # Detect/replace voicing before time warping can obscure the original pitch periods.
    takes = [devoice(t, rng) for t in takes]
    target = int(np.median([len(t) for t in takes]))
    reference = fit(takes[0], target)
    takes = [reference] + [align_take(t, reference) for t in takes[1:]]
    offsets = [0] + [int(rng.uniform(0.008, 0.025) * SR) for _ in takes[1:]]
    mix = np.zeros(max(offset + len(t) for offset, t in zip(offsets, takes)))
    for (_, _, gain), t, offset in zip(voices, takes, offsets):
        mix[offset:offset + len(t)] += t * gain
    # Band-limit like a close whisper, then add a little breath that follows the speech.
    sos = signal.butter(4, [140, 7500], btype="band", fs=SR, output="sos")
    mix = signal.sosfilt(sos, mix)
    env = signal.sosfilt(signal.butter(2, 12, btype="low", fs=SR, output="sos"), np.abs(mix))
    breath = signal.sosfilt(signal.butter(4, [2200, 6500], btype="band", fs=SR, output="sos"), rng.standard_normal(len(mix)))
    mix = mix + breath * env * 0.08
    return peak_normalize(mix)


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
    echoes = np.zeros(tail_len)
    for delay, gain, cutoff in ((0.11, 0.55, 5000), (0.27, 0.38, 3200), (0.52, 0.26, 2200)):
        tap = np.zeros(tail_len)
        tap[int(delay * SR)] = gain
        echoes += signal.sosfilt(signal.butter(2, cutoff, btype="low", fs=SR, output="sos"), tap)
    reverb = np.zeros(tail_len)
    pre_delay = int(0.05 * SR)
    reverb[pre_delay:] = tail[:-pre_delay]
    band = signal.butter(2, [200, 6000], btype="band", fs=SR, output="sos")
    echoes = signal.sosfilt(band, echoes)
    reverb = signal.sosfilt(band, reverb)
    # Set total tail energy relative to the echoes, not amplitude per random sample.
    reverb *= 0.45 * np.sqrt(np.sum(echoes ** 2) / max(np.sum(reverb ** 2), 1e-20))
    ir = echoes + reverb
    if not len(dry):
        return np.zeros(tail_len)
    out = signal.fftconvolve(dry, ir)
    n = int(0.5 * SR)
    out[-n:] *= np.linspace(1, 0, n)  # end on silence, never mid-tail
    return peak_normalize(out)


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
    """Peak autocorrelation, 0 to 1; vowel resonances can raise it even without pitch."""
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
    ap.add_argument("--lines", type=Path, default=LINES, help="JSON line bank (non-runtime banks must write outside public/)")
    ap.add_argument("--engine", choices=["espeak", "kokoro"], default="kokoro")
    ap.add_argument("--out-dir", type=Path, help="write audio and manifest here (default: public/audio/voices)")
    args = ap.parse_args()
    global ENGINE
    ENGINE = args.engine
    global OUT
    if args.out_dir:
        OUT = args.out_dir

    lines = json.loads(args.lines.read_text())
    if args.lines.resolve() != (ROOT / "src/audio/voiceLines.json").resolve() and (OUT.resolve() == ROOT / "public" or ROOT / "public" in OUT.resolve().parents):
        ap.error("custom/draft banks must write outside public/; use --out-dir _kokoro/preview")
    ids = set()
    if not isinstance(lines, list): ap.error("line bank must be a JSON list")
    for line in lines:
        if not isinstance(line, dict) or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", str(line.get("id", ""))) or not isinstance(line.get("text"), str) or not line["text"].strip():
            ap.error("every line needs a safe, unique id and non-empty text")
        if line["id"] in ids: ap.error(f"duplicate line id: {line['id']}")
        ids.add(line["id"])
    if args.only and not any(line["id"] == args.only for line in lines):
        ap.error(f"unknown line id: {args.only}")
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {
        "note": f"Placeholder whispers made with {'Kokoro' if ENGINE == 'kokoro' else 'eSpeak NG'} (tools/make-whispers.py). Replace with real recordings.",
        "speaker": SPEAKER,
        "formats": ["ogg", "mp4"],
        "lines": {},
    }
    manifest_path = OUT / "manifest.json"
    existing = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    manifest["contentReview"] = existing.get("contentReview", {"clinical": "pending", "livedExperience": "pending"})
    if args.only and manifest_path.exists():
        manifest["lines"].update(json.loads(manifest_path.read_text())["lines"])
    manifest["generation"] = {}
    if args.only and manifest_path.exists():
        manifest["generation"].update(json.loads(manifest_path.read_text()).get("generation", {}))
    generator_hash = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
    model = KOKORO_DIR / "model_quantized.onnx"
    model_hash = hashlib.sha256(model.read_bytes()).hexdigest() if ENGINE == "kokoro" and model.is_file() else None
    source_hash = hashlib.sha256(args.lines.read_bytes()).hexdigest()
    dependencies = {}
    for package in ["numpy", "scipy", "kokoro-onnx", "onnxruntime", "espeakng-loader", "pyworld"]:
        try: dependencies[package] = importlib.metadata.version(package)
        except importlib.metadata.PackageNotFoundError: pass
    voices = assign_voices([line["id"] for line in lines])
    generated = 0
    destination = OUT
    # Stage everything first: failed generation must not leave a partially replaced runtime bank.
    with tempfile.TemporaryDirectory() as tmp:
        OUT = Path(tmp) / "encoded"
        OUT.mkdir()
        for line in lines:
            if args.only and line["id"] != args.only:
                continue
            print(f"Generating {line['id']}…", flush=True)
            seed = sum(ord(c) for c in line["id"]) * 977
            rng = np.random.default_rng(seed)
            voice = line.get("voice") or voices[line["id"]] if ENGINE == "kokoro" else "espeak-stack"
            performance = whisper_stack(line["text"], rng, voice if ENGINE == "kokoro" else None)
            dry = pad(performance)
            wet_take = pad(wet(performance, rng))
            stem = f"voice-{SPEAKER}-{line['id']}"
            for suffix, audio in (("", dry), ("-wet", wet_take)):
                wav = Path(tmp) / f"{stem}{suffix}.wav"
                write_wav(wav, audio)
                encode(wav, f"{stem}{suffix}")
            manifest["lines"][line["id"]] = {"dry": stem, "wet": f"{stem}-wet"}
            manifest["generation"][line["id"]] = {
                "engine": ENGINE, "voice": voice, "method": "world-unvoiced" if ENGINE == "kokoro" else "lpc-stack", "text": line["text"], "source_sha256": source_hash,
                "generator_sha256": generator_hash, "model_sha256": model_hash, "dependencies": dependencies,
            }
            generated += 1
            print(f"{line['id']:<20} {voice:<12} {len(dry) / SR:4.1f}s dry  periodicity {periodicity(dry):.2f}  {line['text']}", flush=True)
            if args.spectrogram == line["id"]:
                png = Path(tmp) / f"{line['id']}.png"
                spectrogram_png(dry, png, f"{line['id']} (dry)")
                target = Path("/tmp") / f"{line['id']}.png"
                target.write_bytes(png.read_bytes())
                print("spectrogram:", target)
        for file in OUT.iterdir():
            shutil.copy2(file, destination / file.name)
    OUT = destination
    temporary_manifest = manifest_path.with_suffix(".json.tmp")
    temporary_manifest.write_text(json.dumps(manifest, indent=2) + "\n")
    temporary_manifest.replace(manifest_path)
    print(f"wrote {generated} lines to {OUT}")


if __name__ == "__main__":
    main()
