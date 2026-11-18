"""DSP and regeneration regressions. Run with the voice-generation venv:

    .venv-voices/bin/python -m unittest discover -s tools -p 'test_make_whispers.py'
"""
import contextlib
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import numpy as np
from scipy import signal

spec = importlib.util.spec_from_file_location("make_whispers", Path(__file__).with_name("make-whispers.py"))
whispers = importlib.util.module_from_spec(spec)
spec.loader.exec_module(whispers)
SR = whispers.SR


def vowel(seconds=1.0, pitch=140):
    """A periodic source through three known vocal-tract resonances."""
    excitation = np.zeros(int(seconds * SR))
    excitation[::int(SR / pitch)] = 1
    x = excitation
    for frequency, bandwidth in ((600, 90), (1500, 120), (2600, 160)):
        radius = np.exp(-np.pi * bandwidth / SR)
        x = signal.lfilter([1], [1, -2 * radius * np.cos(2 * np.pi * frequency / SR), radius**2], x)
    return x / np.abs(x).max() * 0.4


def whiten_vowel(x):
    for frequency, bandwidth in ((600, 90), (1500, 120), (2600, 160)):
        radius = np.exp(-np.pi * bandwidth / SR)
        x = signal.lfilter([1, -2 * radius * np.cos(2 * np.pi * frequency / SR), radius**2], [1], x)
    return x[SR // 10:]


class WhisperTests(unittest.TestCase):
    def test_devoice_removes_pitch_but_keeps_formant_locations(self):
        x = vowel()
        y = whispers.devoice(x, np.random.default_rng(7))
        self.assertEqual(len(x), len(y))
        # Whitening prevents narrow vowel resonances from being mistaken for pitch.
        self.assertLess(whispers.periodicity(whiten_vowel(y)), 0.2)
        f, power = signal.welch(y[SR // 10:], SR, nperseg=8192)
        for formant in (600, 1500, 2600):
            region = (f > formant - 250) & (f < formant + 250)
            peak = f[region][np.argmax(power[region])]
            self.assertLess(abs(peak - formant), 100)

    def test_unvoiced_consonants_are_preserved(self):
        x = signal.sosfilt(signal.butter(4, [2500, 7000], btype="band", fs=SR, output="sos"),
                           np.random.default_rng(12).standard_normal(SR)) * 0.1
        y = whispers.devoice(x, np.random.default_rng(7))
        self.assertGreater(np.corrcoef(x, y)[0, 1], 0.95)

    def test_conversion_handles_low_and_high_voice_registers(self):
        for pitch in (60, 80, 140, 280, 440):
            with self.subTest(pitch=pitch):
                x = vowel(pitch=pitch)
                y = whispers.devoice(x, np.random.default_rng(7))
                self.assertLess(abs(np.corrcoef(x, y)[0, 1]), 0.1)
                self.assertLess(whispers.periodicity(whiten_vowel(y)), 0.2)

    def test_silent_and_short_input_stays_finite(self):
        for x in (np.zeros(0), np.zeros(8), np.zeros(SR), vowel()[:80]):
            with self.subTest(length=len(x)):
                if not np.any(x):
                    np.testing.assert_array_equal(whispers.trim(x), x)
                y = whispers.devoice(x, np.random.default_rng(7))
                self.assertEqual(len(x), len(y))
                self.assertTrue(np.isfinite(y).all())
        self.assertFalse(np.any(whispers.wet(np.zeros(1000), np.random.default_rng(7))))

    def test_default_engine_actually_removes_pitch(self):
        with patch.object(whispers, "ENGINE", "kokoro"), patch.object(whispers, "kokoro_speak", return_value=vowel()):
            y = whispers.whisper_stack("test", np.random.default_rng(5))
        # WORLD's pitch tracker: every frame of the vowel is voiced; almost none of the whisper may be.
        import pyworld as pw
        def voiced(x):
            f0, _ = pw.harvest(np.ascontiguousarray(x, dtype=np.float64), SR, f0_floor=60, f0_ceil=500)
            return float(np.mean(f0 > 0))
        self.assertGreater(voiced(vowel()), 0.9)
        self.assertLess(voiced(y), 0.1)

    def test_world_whisper_has_no_pitch_and_keeps_its_length(self):
        for pitch in (90, 140, 240):
            with self.subTest(pitch=pitch):
                x = vowel(pitch=pitch)
                y = whispers.world_whisper(x, formant=1.0)  # unshifted, so the whitening filter matches
                self.assertEqual(len(y), len(x))
                self.assertTrue(np.isfinite(y).all())
                self.assertLess(whispers.periodicity(whiten_vowel(y)), 0.5 * whispers.periodicity(whiten_vowel(x)))
        self.assertFalse(np.any(whispers.world_whisper(np.zeros(100))))

    def test_lines_are_spread_over_many_voices(self):
        ids = [f"line-{n}" for n in range(75)]
        voices = whispers.assign_voices(ids)
        counts = {v: list(voices.values()).count(v) for v in set(voices.values())}
        self.assertEqual(len(counts), len(whispers.KOKORO_VOICES))
        self.assertLessEqual(max(counts.values()) - min(counts.values()), 1)
        self.assertEqual(voices, whispers.assign_voices(list(reversed(ids))))
        self.assertIn("young", counts)  # the younger voice type gets its share

    def test_young_voice_is_a_kokoro_voice_with_higher_formants(self):
        kokoro, formant = whispers.VOICE_TYPES["young"]
        self.assertTrue(kokoro.startswith("bf_"))
        self.assertGreater(formant, max(f for name, _, f in whispers.KOKORO_VOICES if name != "young") + 0.1)

    def test_alignment_matches_internal_speech_transitions(self):
        t = np.arange(int(1.5 * SR)) / SR
        def phrase(centres):
            return sum(np.exp(-((t - centre) / 0.04) ** 2) * np.sin(2 * np.pi * frequency * t)
                       for centre, frequency in zip(centres, (700, 2000, 4000)))
        reference = phrase((0.2, 0.65, 1.2))
        take = phrase((0.2, 0.82, 1.2))
        aligned = whispers.align_take(take, reference)
        second_word = signal.sosfilt(signal.butter(3, [1800, 2200], btype="band", fs=SR, output="sos"), aligned)
        energy = second_word ** 2
        centre = np.sum(t * energy) / np.sum(energy)
        self.assertLess(abs(centre - 0.65), 0.04)
        self.assertEqual(len(aligned), len(reference))
        self.assertTrue(np.isfinite(aligned).all())

    def test_stack_keeps_complete_takes_without_duration_drift(self):
        # A long, constant-level phrase makes the old +/-5% duration jitter observable.
        x = np.ones(4 * SR)
        fitted_lengths = []
        original_fit = whispers.fit
        def track_fit(audio, length):
            fitted_lengths.append(length)
            return original_fit(audio, length)
        with patch.object(whispers, "ENGINE", "espeak"), patch.object(whispers, "speak", return_value=x), \
                patch.object(whispers, "devoice", side_effect=lambda audio, rng: audio), \
                patch.object(whispers, "fit", side_effect=track_fit):
            mixed = whispers.whisper_stack("test", np.random.default_rng(0))
        self.assertTrue(fitted_lengths)
        self.assertTrue(all(length == len(x) for length in fitted_lengths))
        self.assertGreaterEqual(len(mixed), len(x))
        self.assertLessEqual(len(mixed), len(x) + int(0.025 * SR))

    def test_echoes_are_audible_above_the_diffuse_tail(self):
        y = whispers.wet(np.array([1.0]), np.random.default_rng(10))
        echo_regions = np.zeros(len(y), dtype=bool)
        for delay in (0.11, 0.27, 0.52):
            start = int(delay * SR)
            echo_regions[start:start + int(0.025 * SR)] = True
        echo_energy = np.sum(y[echo_regions] ** 2)
        tail_energy = np.sum(y[~echo_regions] ** 2)
        self.assertLess(tail_energy / echo_energy, 0.6)
        self.assertFalse(np.any(y[:int(0.05 * SR)] > 1e-10))
        self.assertGreater(len(y), 4 * SR)
        self.assertAlmostEqual(y[-1], 0)

    def test_partial_generation_preserves_manifest_and_reuses_the_dry_take(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            lines = directory / "lines.json"
            lines.write_text(json.dumps([{"id": "first", "text": "Are you sure?"}, {"id": "second", "text": "Check again."}]))
            manifest = directory / "manifest.json"
            other = {"dry": "voice-a-second", "wet": "voice-a-second-wet"}
            manifest.write_text(json.dumps({"formats": ["ogg", "mp4"], "lines": {"second": other}}))
            dry = vowel(0.2)
            with patch.object(whispers, "OUT", directory), patch.object(whispers, "LINES", lines), \
                    patch.object(whispers, "whisper_stack", return_value=dry) as synth, \
                    patch.object(whispers, "wet", wraps=whispers.wet) as wet, \
                    patch.object(whispers, "encode"), patch("sys.argv", ["make-whispers.py", "--only", "first"]), \
                    contextlib.redirect_stdout(io.StringIO()):
                whispers.main()
            entries = json.loads(manifest.read_text())["lines"]
            self.assertEqual(entries["second"], other)
            self.assertIn("first", entries)
            self.assertEqual(synth.call_count, 1)
            np.testing.assert_array_equal(wet.call_args.args[0], dry)

    def test_unknown_line_does_not_replace_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            manifest = directory / "manifest.json"
            manifest.write_text('{"lines": {"existing": {}}}')
            before = manifest.read_bytes()
            with patch.object(whispers, "OUT", directory), patch("sys.argv", ["make-whispers.py", "--only", "missing"]), \
                    contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                whispers.main()
            self.assertEqual(before, manifest.read_bytes())

class GenerationRoutingTests(unittest.TestCase):
    def test_custom_bank_cannot_write_to_public_audio(self):
        with tempfile.TemporaryDirectory() as tmp:
            lines=Path(tmp)/'lines.json'
            lines.write_text(json.dumps([{'id':'draft-first','text':'Are you sure?'}]))
            with patch.object(whispers,'OUT',whispers.ROOT/'public/audio/voices'), \
                    patch('sys.argv',['make-whispers.py','--lines',str(lines)]), \
                    patch.object(whispers,'whisper_stack') as synth, \
                    contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                whispers.main()
            synth.assert_not_called()

    def test_failed_generation_preserves_existing_audio_and_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory=Path(tmp)
            lines=directory/'lines.json'
            lines.write_text(json.dumps([{'id':'first','text':'Are you sure?'},{'id':'second','text':'Check again.'}]))
            manifest=directory/'manifest.json'
            manifest.write_text('{"lines":{"first":{"dry":"original"}}}')
            audio=directory/'voice-t-first.ogg'
            audio.write_bytes(b'original audio')
            before=manifest.read_bytes()
            def encode_stub(wav,stem):
                for ext in ['ogg','mp4']:(whispers.OUT/f'{stem}.{ext}').write_bytes(b'staged audio')
            with patch.object(whispers,'OUT',directory),patch.object(whispers,'LINES',lines), \
                    patch.object(whispers,'whisper_stack',side_effect=[vowel(0.2),RuntimeError('generation failed')]), \
                    patch.object(whispers,'encode',side_effect=encode_stub), \
                    patch('sys.argv',['make-whispers.py']),contextlib.redirect_stdout(io.StringIO()),self.assertRaises(RuntimeError):
                whispers.main()
            self.assertEqual(audio.read_bytes(),b'original audio')
            self.assertEqual(manifest.read_bytes(),before)


if __name__ == "__main__":
    unittest.main()
