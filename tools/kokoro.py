#!/usr/bin/env python3
"""Local Kokoro workspace. Run `python3 tools/kokoro.py --help` from any directory."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import urllib.request
import venv

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / '_kokoro'
PYTHON = WORK / '.venv' / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
MODELS = WORK / 'models'
REPO = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/4685882'
FILES = {'model_quantized.onnx':'onnx/model_quantized.onnx', **{f'{v}.bin':f'voices/{v}.bin' for v in ['bf_emma','bm_george','bf_isabella','bm_lewis','bf_alice','bm_daniel','bf_lily','bm_fable']}}

def run(args, **kwargs):
    subprocess.run([str(x) for x in args], check=True, cwd=ROOT, **kwargs)

def check():
    issues = []
    if not shutil.which('ffmpeg'): issues.append('ffmpeg missing (install with brew install ffmpeg)')
    if not PYTHON.is_file(): issues.append('Kokoro Python environment missing')
    else:
        result = subprocess.run([str(PYTHON), '-c', 'import numpy, scipy, espeakng_loader, kokoro_onnx, onnxruntime, soundfile, pyworld'], capture_output=True, text=True)
        if result.returncode: issues.append('Kokoro dependencies incomplete: ' + result.stderr.strip())
    for name in FILES:
        p = MODELS / name
        if not p.is_file() or p.stat().st_size == 0: issues.append(f'model file missing: {p}')
    if issues:
        raise SystemExit('\n'.join(issues) + '\nRun: npm run voices:setup')
    print('Kokoro is ready:', WORK, flush=True)

def setup():
    if sys.version_info < (3,11): raise SystemExit('Python 3.11 or later is required.')
    if not PYTHON.is_file(): venv.EnvBuilder(with_pip=True).create(WORK / '.venv')
    run([PYTHON,'-m','pip','install','--cache-dir',WORK/'pip-cache','-r',ROOT/'tools/requirements-kokoro.txt'])
    MODELS.mkdir(parents=True,exist_ok=True)
    for name,remote in FILES.items():
        target=MODELS/name
        if target.is_file() and target.stat().st_size: continue
        # Reuse the model files used for the previous generation on this machine.
        candidates=[Path(os.environ['KOKORO_DIR'])/name] if os.environ.get('KOKORO_DIR') else []
        candidates.append(Path('/tmp/tts/models')/name)
        source=next((p for p in candidates if p.is_file() and p.stat().st_size),None)
        if source: shutil.copy2(source,target)
        else:
            print('Downloading',name,flush=True)
            temporary=target.with_suffix(target.suffix+'.part')
            with urllib.request.urlopen(f'{REPO}/{remote}',timeout=120) as response, temporary.open('wb') as out:
                shutil.copyfileobj(response,out)
            temporary.replace(target)
    check()

def generation_args(preview, only=None, out_dir=None):
    source=ROOT/'docs/voice-lines-draft.json' if preview else ROOT/'src/audio/voiceLines.json'
    output=Path(out_dir).resolve() if out_dir else WORK/'preview' if preview else ROOT/'public/audio/voices'
    public=ROOT/'public'
    if preview and (output == public or public in output.parents):
        raise SystemExit('Draft previews must stay outside public/. Use _kokoro/preview.')
    args=[PYTHON, ROOT/'tools/make-whispers.py','--engine','kokoro','--lines',source,'--out-dir',output]
    if only: args.extend(['--only',only])
    return args

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    sub=parser.add_subparsers(dest='command',required=True)
    sub.add_parser('setup',help='create the local environment and obtain models')
    sub.add_parser('check',help='check dependencies and models without changing anything')
    sub.add_parser('test',help='run the generator regression tests')
    for name in ['generate','preview']:
        p=sub.add_parser(name,help='regenerate the current bank' if name=='generate' else 'generate the extra drafts locally for review')
        p.add_argument('--only',help='generate just one line ID')
        p.add_argument('--out-dir',help='optional output directory')
    args=parser.parse_args()
    if args.command=='setup': setup(); return
    check()
    if args.command=='check': return
    if args.command=='test':
        run([PYTHON,'-m','unittest','discover','-s','tools','-p','test_*.py']); return
    env={**os.environ,'KOKORO_DIR':str(MODELS)}
    run(generation_args(args.command=='preview',args.only,args.out_dir),env=env)

if __name__=='__main__':
    try: main()
    except subprocess.CalledProcessError as error:
        raise SystemExit(f'Kokoro command failed (exit {error.returncode}); see the output above.')
