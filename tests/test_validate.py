import csv
import hashlib
import json
import shutil
import tempfile
import unittest
from pathlib import Path

from scripts import validate as v


class Portable(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.copy = shutil.copytree(v.SKILL, Path(temp.name) / 'formforge')

    def test_clean_install(self):
        self.assertEqual(list(v.package_errors(self.copy)), [])
        self.assertEqual((self.copy/'LICENSE').read_bytes(), (v.ROOT/'LICENSE').read_bytes())
        index = (self.copy/'commands/INDEX.md').read_text()
        for verb in v.COMMANDS:
            self.assertIn(f'[/formforge {verb}]({verb}.md)', index)

    def test_missing_reference_in_copy(self):
        (self.copy/'commands/audit.md').unlink()
        self.assertIn('audit.md', str(list(v.package_errors(self.copy))))

    def test_escaping_reference_even_if_present(self):
        (self.copy.parent/'outside.md').touch()
        (self.copy/'new.md').write_text('[bad](../outside.md)')
        self.assertIn('outside.md', str(list(v.package_errors(self.copy))))

    def test_metadata(self):
        path = self.copy/'SKILL.md'
        for name,desc in [('other','ok'),('formforge',''),('formforge','x'*1025)]:
            path.write_text(f'---\nname: {name}\ndescription: {desc}\n---\n')
            self.assertTrue(list(v.package_errors(self.copy)))

    def test_repeated_headings(self):
        self.assertEqual(v.markdown_anchors('# One two\n## One two\n```sh\n# Ignore\n```\n'),
                         {'one-two','one-two-1'})

    def test_static_fixture_still_checked(self):
        svg = (v.ROOT/'evals/fixtures/poster.svg').read_text()
        self.assertEqual(list(v.svg_errors(svg,artwork=False)), [])
        self.assertTrue(list(v.svg_errors(svg)))
        self.assertTrue(list(v.svg_errors(svg.replace('<rect','<rect onclick="x()"'),artwork=False)))


class Evidence(unittest.TestCase):
    def test_frozen_tasks(self):
        with (v.ROOT/'evals/tasks.tsv').open() as f:
            rows = list(csv.DictReader(f,delimiter='\t'))
        self.assertEqual(len(rows),52)
        self.assertEqual(len(set(r['id'] for r in rows)),52)
        self.assertTrue(all(all(r.values()) for r in rows))

    def test_archives(self):
        for manifest in (v.ROOT/'evals').glob('*/sites/manifest.json'):
            for row in json.loads(manifest.read_text()):
                data = (manifest.parent/(row['run']+'.tar.gz')).read_bytes()
                self.assertEqual(hashlib.sha256(data).hexdigest(), row['sha256'])
                if row['status']==0:
                    self.assertEqual(set(row['observations']), {'320','390','768','1024','1440'})
