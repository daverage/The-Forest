#!/usr/bin/env python3
"""Prepare owner-supplied audio with FFmpeg; originals stay in raw-assets.

Two-pass EBU R128 normalisation (-23 LUFS, -2 dBTP), 48 kHz mono for
spatial effects and stereo for music. Encodes Opus and AAC. The manifest
records every source and cut. Run again after editing cuts to audition.
"""
import array
import json
import math
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / 'raw-assets/Wishlist Sounds'
OUT = ROOT / 'public/audio/supplied'
PREPARED = ROOT / 'raw-assets/prepared-sounds'
SR = 48000

def run(args):
    return subprocess.run(['ffmpeg', '-nostdin', '-hide_banner', '-y', *args], capture_output=True, check=True)

def duration(p):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(p)]))

def cuts(p, seconds, count):
    """Choose separate energetic events, retaining a little leading context."""
    data = array.array('f', run(['-i', str(p), '-ac', '1', '-ar', '1000', '-f', 'f32le', '-']).stdout)
    blocks = [(sum(v*v for v in data[i:i+30]), i/1000) for i in range(0, len(data)-30, 30)]
    selected = []
    for _, t in sorted(blocks, reverse=True):
        start = max(0, min(t-0.10, len(data)/1000-seconds))
        if all(abs(start-s) >= seconds+0.15 for s in selected):
            selected.append(start)
            if len(selected) == count: break
    return sorted(selected)

sources_config = json.loads((ROOT / 'tools/supplied-audio-sources.json').read_text())
effects_enabled = (sources_config['effects']['generatedDuringPaidSubscription'] is True or sources_config['effects'].get('nonCommercialReleaseConfirmed') is True)
records = []
# Music (Pixabay Content License): the meadow and explore playlist. Stem -> source filename prefix in RAW.
MUSIC = [('happy-guitar','andriig-happy'),('classical-piano','andriih-classical'),
         ('calm-guitar-1','litesaturation-calm-guitar-music-free'),('calm-guitar-2','litesaturation-calm-guitar-no-copyright'),
         ('calm-guitar-3','litesaturation-calm-guitar-background-music'),('calm-1','leberch-calm-589656'),('calm-2','leberch-calm-calm-music')]
MUSIC_STEMS = [stem for stem,_ in MUSIC]

def make_seamless(temp, seconds, stereo):
    """Blend the last `seconds` into the first and drop them, so the file loops with no seam (for a looping bed, e.g. the brook)."""
    ch = 2 if stereo else 1
    a = array.array('f', run(['-i', str(temp), '-f', 'f32le', '-ac', str(ch), '-ar', str(SR), '-']).stdout)
    frames = int(seconds * SR)
    L = frames * ch
    n = len(a) - L
    for i in range(L):
        k = (i // ch) / frames
        a[i] = a[i] * math.sin(k * math.pi / 2) + a[n + i] * math.cos(k * math.pi / 2)
    del a[n:]
    subprocess.run(['ffmpeg', '-nostdin', '-hide_banner', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', str(temp)], input=a.tobytes(), capture_output=True, check=True)

def encode(stem, sources, seconds=None, start=0, crossfade=0, prepared=False, stereo=False, loop=0):
    if stem not in MUSIC_STEMS and not effects_enabled:
        prepared = True
    dest = PREPARED if prepared else OUT
    dest.mkdir(parents=True, exist_ok=True)
    temp = PREPARED / (stem + '-input.wav')
    PREPARED.mkdir(parents=True, exist_ok=True)
    inputs = []
    for p in sources: inputs += ['-i', str(p)]
    if crossfade and len(sources) > 1:
        filters=[]
        for i in range(1,len(sources)):
            a='0:a' if i==1 else 'x'+str(i-1)
            filters.append(f'[{a}][{i}:a]acrossfade=d={crossfade}:c1=qsin:c2=qsin[x{i}]')
        run([*inputs, '-filter_complex', ';'.join(filters), '-map', f'[x{len(sources)-1}]', '-ac', '2' if stereo else '1', '-ar', str(SR), str(temp)])
    else:
        trim = ['-ss', str(start)] + (['-t', str(seconds)] if seconds else [])
        run([*inputs, *trim, '-ac', '2' if stereo else '1', '-ar', str(SR), str(temp)])
    if loop:
        make_seamless(temp, loop, stereo)
    n=duration(temp)
    fade = f'afade=t=in:d=0.015,afade=t=out:st={max(0,n-0.06)}:d=0.06,' if seconds else ''
    measured=run(['-i',str(temp),'-af',fade+'loudnorm=I=-23:TP=-2:LRA=11:print_format=json','-f','null','-']).stderr.decode()
    stats=json.JSONDecoder().raw_decode(measured[measured.rfind('{'):])[0]
    norm=(f"loudnorm=I=-23:TP=-2:LRA=11:measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:"
          f"measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}:offset={stats['target_offset']}:linear=true")
    for fmt,codec,rate in [('ogg','libopus','80k' if stereo else '48k'),('mp4','aac','96k' if stereo else '64k')]:
        output = dest/(stem+'.'+fmt)
        args = ['-i',str(temp),'-af',fade+norm,'-ar',str(SR),'-c:a',codec,'-b:a',rate,str(output)]
        run(args)
        # Lossy encoding/priming changes short-clip loudness and can overshoot peaks.
        # Measure the decoded delivery file and correct from the PCM source, never by transcoding lossy audio.
        log = run(['-i',str(output),'-af','loudnorm=print_format=json','-f','null','-']).stderr.decode()
        delivered = json.JSONDecoder().raw_decode(log[log.rfind('{'):])[0]
        correction = min(-23-float(delivered['input_i']), -2.5-float(delivered['input_tp']))
        if abs(correction) > 0.2:
            args[3] = fade+norm+f',volume={correction}dB'
            run(args)
    temp.unlink()
    records.append(dict(stem=stem,sources=[p.name for p in sources],start=round(start,3),seconds=round(n,3),inputLUFS=stats['input_i'],preparedOnly=prepared))
    print(stem,round(n,2),flush=True)

def group(prefix): return sorted(RAW.glob(prefix+'*.wav'))

def write_manifest(all_records):
    (OUT/'manifest.json').write_text(json.dumps({'enabled':effects_enabled,'formats':['ogg','mp4'],'files':{r['stem']:r['stem'] for r in all_records if not r['preparedOnly'] and r['stem'] not in [*MUSIC_STEMS,'meadow-bed']},'records':all_records},indent=2)+'\n')

def water():
    # The brook in explore (2026-11-13): the owner's "gentle water flowing" take (preferred to the earlier four "gentle sound of
    # water" takes), made into a seamless loop.
    encode('water-brook', sorted(RAW.glob('gentle_water_flowing*.wav'))[:1], loop=2.5)
    # Wading through it (2026-11-13): one take with two steps in shallow water, cut into one file per step.
    for i, (start, length) in enumerate([(0.0, 0.72), (0.93, 0.8)]):
        for p in sorted(RAW.glob('footsteps_in_shallow*.wav'))[:1]:
            encode(f'step-water-{i}', [p], length, start)

if '--water' in sys.argv:
    water()
    old = json.loads((OUT/'manifest.json').read_text())['records']
    fresh = {r['stem'] for r in records}
    write_manifest([r for r in old if r['stem'] not in fresh] + records)
    sys.exit(0)

if '--music' in sys.argv:
    # Music only (new tracks added later): the effects stay as they are, their manifest records are kept.
    for stem,name in MUSIC:
        if not (OUT/(stem+'.ogg')).exists() or '--all-music' in sys.argv:
            encode(stem,list(RAW.glob(name+'*.mp3')),stereo=True)
    old = json.loads((OUT/'manifest.json').read_text())['records']
    fresh = {r['stem'] for r in records}
    write_manifest([r for r in old if r['stem'] not in fresh] + records)
    sys.exit(0)

for surface in ['leaves','grass']:
    for i,p in enumerate(group('Footsteps_on_'+surface)):
        for j,start in enumerate(cuts(p,0.55,2)):
            encode(f'step-{surface}-{i*2+j}',[p],0.55,start)
for i,p in enumerate(group('Individual_bird')):
    for j,start in enumerate(cuts(p,3,2)):
        encode(f'bird-{i*2+j}',[p],3,start)
encode('wind',[*group('Wind_in_branches')[:2]],crossfade=3)
encode('dark-strings',[*group('Dark_pad')[:2]],crossfade=3)
encode('meadow-bed',group('60_s_or_more'),crossfade=3,stereo=True)
# Breathing is the watcher's (2026-11-11); swallow/clothing and ringing are still prepared only.
for i,p in enumerate(group('Held_breath')):
    encode(f'breath-{i}',[p])
for prefix,stem in [('Swallow,','rustle'),('Faint_high','ring')]:
    for i,p in enumerate(group(prefix)):
        encode(f'{stem}-{i}',[p],prepared=True)
for stem,name in MUSIC:
    encode(stem,list(RAW.glob(name+'*.mp3')),stereo=True)
water()
write_manifest(records)
