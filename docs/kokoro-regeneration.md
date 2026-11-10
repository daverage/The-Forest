# Regenerating whispers with Kokoro

Run these commands from the repository root. Python 3.11+ and FFmpeg are required. Setup creates an ignored `_kokoro/` workspace containing the environment, models and draft previews. No ElevenLabs subscription is involved.

```bash
npm run voices:setup
npm run voices:check
```

Setup installs the Python requirements and obtains Kokoro 82M's quantised ONNX model and three stock voices (`af_nicole`, `bf_emma`, `am_puck`). It reuses existing files from `KOKORO_DIR` or `/tmp/tts/models` when available; otherwise it downloads the files from [the ONNX Community model repository](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/4685882). Model/source files stay out of git and out of the website.

## Regenerate the current experience

```bash
# All 81 current runtime lines, replacing their generated audio:
npm run voices:generate

# Or regenerate one line, preserving other manifest entries:
npm run voices:generate -- --only doubt-1-01
```

Input: `src/audio/voiceLines.json`. Output: `public/audio/voices/` — dry and echo-return takes in Opus `.ogg` and AAC `.mp4`, plus `manifest.json`. The generator uses the improved de-voicing and aligned three-voice stack. It renders into a temporary directory first; a synthesis/encoding failure does not partially replace the existing bank. The manifest records each generated line's text and hashes of the source bank, generator and Kokoro model.

If you want to listen before replacing the current files:

```bash
npm run voices:generate -- --only doubt-1-01 --out-dir _kokoro/listen
```

Listen to `voice-t-doubt-1-01.ogg` for the dry whisper and `voice-t-doubt-1-01-wet.ogg` for its echo return. The experience plays both together; a wet take by itself is not representative of the voice. Refresh the experience after regenerating its public files.

## Preview the additional lines locally

```bash
# Start with one short preview:
npm run voices:preview -- --only doubt-1-draft-01

# Or render all 63 extra drafts:
npm run voices:preview
```

Input: `docs/voice-lines-draft.json`. Output: `_kokoro/preview/`. Draft previews are never loaded by the experience. Both the wrapper and generator reject draft/custom banks targeting `public/`. The owner requested integration of all 63 additional lines into the runtime bank; they now have separate, conventional runtime IDs. Clinical and lived-experience review remains pending. Preview generation still writes only to `_kokoro/preview/` and does not overwrite runtime files. Panic lines are level 3 and Full-only.

The readable draft list is `docs/voice-lines-draft.md`; keep its table in step with the JSON. The previous recording-kit list has been consolidated here, exact duplicates removed, and the conflicting “You're a burden” line removed. No replacement dialogue was invented.

## Checks

```bash
npm run voices:test
npm test
npm run build
```

The Python tests exercise whisper DSP, preview/output routing, draft IDs, partial regeneration and failure preservation. Setup can be rerun after a missing dependency/model message. The older `.venv-voices/` directory is not used by these commands. `KOKORO_DIR` is set automatically to `_kokoro/models` by the wrapper.

Optional spectrograms require Matplotlib; it is not installed by the default setup. The normal generation commands do not need it.
