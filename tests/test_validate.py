import csv
import hashlib
import json
import shutil
import tarfile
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

    def test_installed_fragments(self):
        sample = self.copy/'demo.md'
        sample.write_text('# Test\n[ok](#test) [bad](#absent) [also bad](SKILL.md#absent)')
        errors = list(v.package_errors(self.copy))
        self.assertEqual(len(errors), 2)
        self.assertTrue(all('#absent' in message for message in errors))

    def test_router_contract(self):
        body = (self.copy/'SKILL.md').read_text()
        self.assertIn('exactly', body)
        self.assertIn('required context', body)
        self.assertNotIn('open only the matching file', body)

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
        for suite in ('baselines', 'reports', 'validation', 'integrated'):
            directory = v.ROOT/'evals'/suite/'sites'
            records = json.loads((directory/'manifest.json').read_text())
            self.assertTrue(records)
            self.assertEqual(len(records), len({row['run'] for row in records}))
            self.assertEqual({p.name[:-7] for p in directory.glob('*.tar.gz')},
                             {row['run'] for row in records})
            for row in records:
                run = row['run']
                path = directory/(run+'.tar.gz')
                self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), row['sha256'])
                with tarfile.open(path) as archive:
                    names = {m.name for m in archive if m.isfile() and m.size > 0}
                    for name in ('run.json', 'prompt.txt', 'trace.json'):
                        self.assertIn(f'{run}/{name}', names)
                    meta = json.load(archive.extractfile(f'{run}/run.json'))
                    self.assertEqual(meta['status'], row['status'])
                    self.assertEqual(meta['usage'], row['usage'])
                    if row['status'] != 0:
                        continue
                    self.assertIn(f'{run}/index.html', names)
                    self.assertIn(f'{run}/390/interaction.webm', names)
                    self.assertEqual(set(row['observations']), {'320','390','768','1024','1440'})
                    for width, observation in row['observations'].items():
                        for name in ('full.jpg', 'viewport.jpg', 'log.json'):
                            self.assertIn(f'{run}/{width}/{name}', names)
                        log = json.load(archive.extractfile(f'{run}/{width}/log.json'))
                        self.assertEqual(log['width'], int(width))
                        self.assertEqual(log.get('journey','UNVERIFIED'), observation['journey'])
                        if log.get('journey')=='completed probes':
                            self.assertIn(f'{run}/{width}/state.jpg', names)

    def test_freeze_receipt(self):
        for line in (v.ROOT/'evals/rubrics/epoch1.sha256').read_text().splitlines():
            digest, path = line.split()
            self.assertEqual(hashlib.sha256((v.ROOT/path).read_bytes()).hexdigest(), digest, path)

    def test_reports_match_evidence(self):
        from subprocess import check_output
        import sys
        root = v.ROOT/'evals'
        for script, report in [('summary.py','results.md'),('results.py','ballots.md')]:
            output = check_output([sys.executable, root/'runners'/script], text=True)
            self.assertEqual(output, (root/'reports'/report).read_text())
        runs = {r['run'] for path in root.glob('*/sites/manifest.json')
                for r in json.loads(path.read_text())}
        data = (root/'reports/lighthouse.jsonl').read_text().splitlines()
        self.assertEqual({json.loads(line)['run'] for line in data}, runs)
        self.assertEqual(len(data), len(runs))

    def test_repair_evidence(self):
        for case in ('D01', 'D02', 'V02'):
            name = case+'-repair'
            with tarfile.open(v.ROOT/'evals/repairs'/(name+'.tar.gz')) as archive:
                for width in [320, 390, 768, 1024, 1440]:
                    record = json.load(archive.extractfile(f'{name}/{width}/log.json'))
                    self.assertEqual(record['journey'], 'completed probes')
                    self.assertEqual(record['initial']['overflow'], 0)
                    self.assertEqual(record['axe'], [])
                    self.assertEqual(record['stateAxe'], [])

    def test_heading_replay(self):
        folder = v.ROOT/'evals/reports/checks'
        def records(stem):
            rows = (folder/(stem+'.jsonl')).read_text().splitlines()
            return {row['run']:row for row in map(json.loads,rows)}
        control, replay = records('resize'), records('heading')
        expected = {row['run'] for suite in ['baselines','reports','integrated']
                    for row in json.loads((v.ROOT/'evals'/suite/'sites/manifest.json').read_text())}
        self.assertEqual(set(control), expected)
        self.assertEqual(set(replay), expected)
        for run in expected:
            for state in ('initial','enlarged'):
                with self.subTest(run=run, state=state):
                    before, after = control[run][state], replay[run][state]
                    self.assertEqual(before['width'], after['width'])
                    self.assertEqual(bool(before['clipped']), bool(after['probe']))
