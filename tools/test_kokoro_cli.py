"""Stdlib-only tests for output routing and the consolidated draft bank."""
import importlib.util
import json
from pathlib import Path
import unittest

spec=importlib.util.spec_from_file_location('kokoro_cli',Path(__file__).with_name('kokoro.py'))
cli=importlib.util.module_from_spec(spec)
spec.loader.exec_module(cli)

class KokoroCliTests(unittest.TestCase):
    def test_runtime_generation_uses_kokoro_and_the_current_bank(self):
        args=[str(x) for x in cli.generation_args(False,'doubt-1-01')]
        self.assertIn('kokoro',args)
        self.assertIn(str(cli.ROOT/'src/audio/voiceLines.json'),args)
        self.assertIn(str(cli.ROOT/'public/audio/voices'),args)
        self.assertEqual(args[-2:],['--only','doubt-1-01'])

    def test_draft_generation_stays_in_the_local_workspace(self):
        args=[str(x) for x in cli.generation_args(True)]
        self.assertIn(str(cli.WORK/'preview'),args)
        self.assertIn(str(cli.ROOT/'docs/voice-lines-draft.json'),args)
        with self.assertRaises(SystemExit):cli.generation_args(True,out_dir=cli.ROOT/'public/audio/voices')
        with self.assertRaises(SystemExit):cli.generation_args(True,out_dir=cli.ROOT/'public/audio/../previews')

    def test_preview_lines_map_to_the_integrated_runtime_bank(self):
        drafts=json.loads((cli.ROOT/'docs/voice-lines-draft.json').read_text())
        runtime=json.loads((cli.ROOT/'src/audio/voiceLines.json').read_text())
        self.assertEqual(len(drafts),58)
        self.assertEqual(len({x['id'] for x in drafts}),58)
        self.assertEqual(len({x['text'] for x in drafts}),58)
        self.assertEqual(len(runtime),75)
        by_text={x['text']:x for x in runtime}
        self.assertEqual(len(by_text),75)
        for line in drafts:
            self.assertEqual(by_text[line['text']]['theme'],line['theme'])
            self.assertEqual(by_text[line['text']]['level'],line['level'])
        self.assertFalse({x['id'] for x in runtime}&{x['id'] for x in drafts})
        self.assertNotIn("You're a burden.",{x['text'] for x in drafts})
        markdown=(cli.ROOT/'docs/voice-lines-draft.md').read_text()
        for x in drafts:
            self.assertIn(x['id'],markdown)
            self.assertIn(x['text'],markdown)

if __name__=='__main__':unittest.main()
