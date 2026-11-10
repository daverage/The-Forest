# Voice playback diagnosis — 10 November 2026

Playtest report: whispers were inaudible, appeared to arrive only around distress 50, and then came thick and fast.

## Reproduction and causes

`npx vitest run src/audio/AudioDirector.test.ts src/audio/VoiceDirector.test.ts` reproduced two faults before the changes:

- The first Standard whisper at distress 20 had combined dry-layer/bus gain **0.00513**, approximately −45.8 dB before distance attenuation. The adapter began the phrase as soon as the shared 25-second dread ramp crossed 0.02, so the phrase finished while the bus was nearly silent. There was no distress-50 start threshold: the long fade concealed earlier phrases.
- At distress 25, Standard scheduled **20 phrases per minute**. The target voice count grew from distress zero, and dividing the interval by that target accelerated starts even at moderate distress. Duration-based packing then increased overlap further at distress 35. Existing overlap tests actually required this density.

FFmpeg measurements of all 81 original dry OGG recordings also found mean full-file RMS approximately **−25.43 dBFS**, with individual means from −27.7 to −23.3 dBFS. Those values include recording padding. This is a further reduction before the intensity bus, emitter volume, spatial attenuation and running factor; it made the fading problem harder to hear.

## Changes

- Keep the initial 20 seconds of nature sounds. Raise the smoothed whisper bus after that opening, independently of the slower dread/echo/heartbeat build. The first phrase still waits for the existing entrance gate, allowing the bus to settle before speech starts. Settings, running reduction, relief and the intensity ceilings remain effective.
- Trim speech padding, then normalize speech towards RMS 0.1 (−20 dBFS), with a 0.89 peak ceiling across both dry and echo buffers and a maximum gain of four. Apply identical gain to both layers. Source audio is unchanged; no regeneration is needed.
- Keep a single active whisper through low/moderate distress. Leave at least four seconds after its words before another starts. Base spacing now ranges from 12 to 2 seconds; concurrent-voice progression begins above distress 60. High-distress overlaps have at least 1.5 seconds between starts.
- Update the older density tests to assert the new playtest requirements: sparse early speech, reserved high-distress overlap, bounded start rates and retained intensity caps.

## Verification

- Both original regressions now pass: the first low-distress dry-layer/bus gain exceeds 0.15, and the seeded one-minute Standard scenario at distress 25 produces at most eight non-overlapping phrases.
- Decoded all 81 OGG dry/echo pairs using FFmpeg and ran the actual `prepareVoiceBuffer` function on their PCM. Output dry RMS ranged from **−20.75 to −20.00 dBFS**, mean −20.02 dBFS; maximum sample peak in either layer was 0.89. Peak protection accounts for lines below the target. This check covers the OGG bank, not a browser's decoded AAC fallback.
- **43 test files / 296 tests pass**, including matched echo gain, peak protection, unchanged source buffers, intensity ceilings, overlap rate and the first-phrase adapter regression. Type checking and production build pass; the existing bundle-size warning remains.

No live-browser listening test was available in this session. These checks demonstrate the gain and scheduling corrections, not guaranteed perceptual intelligibility on every device. Refresh the local app and start a new visit to check the new mix by ear; the first 20 seconds intentionally remain free of whispers.
