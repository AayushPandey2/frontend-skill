import hashlib
import json
import subprocess
import sys
import tarfile
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'evals/runners'))
import generate_e2 as g2  # noqa: E402


class Epoch2ProtocolTests(unittest.TestCase):
    def test_noprobe_ablation_parity(self):
        with tempfile.TemporaryDirectory() as tmp:
            dst = Path(tmp) / 'noprobe'
            g2.build_noprobe_skill(ROOT / 'skills/formforge', dst)
            self.assertFalse((dst / 'scripts/inspect.js').exists())
            skill_text = (dst / 'SKILL.md').read_text()
            self.assertNotIn('inspect.js', skill_text)
            self.assertNotIn('probe', skill_text.lower())
            vc = (dst / 'references/verification-and-critique.md').read_text()
            self.assertNotIn('inspect.js', vc)
            self.assertNotIn('probe', vc.lower())
            self.assertNotIn('short Latin letters and digits', vc)

            src_files = {
                p.relative_to(ROOT / 'skills/formforge')
                for p in (ROOT / 'skills/formforge').rglob('*')
                if p.is_file()
            }
            dst_files = {p.relative_to(dst) for p in dst.rglob('*') if p.is_file()}
            self.assertEqual(src_files - dst_files, {Path('scripts/inspect.js')})
            self.assertEqual(dst_files - src_files, set())

            changed_ok = {Path('SKILL.md'), Path('references/verification-and-critique.md')}
            for rel in dst_files:
                if rel in changed_ok:
                    continue
                self.assertEqual(
                    (dst / rel).read_bytes(),
                    (ROOT / 'skills/formforge' / rel).read_bytes(),
                    f'Unexpected diff in {rel}',
                )

    def test_browser_tool_probe_isolation(self):
        with tempfile.TemporaryDirectory() as tmp:
            t = Path(tmp)
            html = t / 'page.html'
            html.write_text('<!doctype html><html><body><h1>Test</h1><button aria-label="Go">Run</button></body></html>')
            out_noprobe = t / 'out_np'
            out_probe = t / 'out_p'
            subprocess.run(
                ['node', str(ROOT / 'evals/runners/browser_tool.mjs'), str(html), str(out_noprobe)],
                cwd=ROOT, check=True, capture_output=True, text=True,
            )
            subprocess.run(
                ['node', str(ROOT / 'evals/runners/browser_tool.mjs'), str(html), str(out_probe),
                 '--probe', str(ROOT / 'skills/formforge/scripts/inspect.js')],
                cwd=ROOT, check=True, capture_output=True, text=True,
            )
            np_data = json.loads((out_noprobe / 'feedback.json').read_text())
            p_data = json.loads((out_probe / 'feedback.json').read_text())
            self.assertTrue((out_noprobe / 'feedback.jpg').is_file())
            self.assertTrue((out_probe / 'feedback.jpg').is_file())
            self.assertNotIn('probe', np_data['views']['320'])
            self.assertIn('probe', p_data['views']['320'])
            self.assertIn('zoom200-1280', p_data['views'])
            self.assertIn('bodyFontScaled', p_data['views']['320-text200'])
            issues = [f['issue'] for f in p_data['views']['320']['probe']['findings']]
            self.assertIn('compare visible text with accessible name', issues)

    def test_epoch2_freeze_receipt_when_present(self):
        receipt = ROOT / 'evals/rubrics/epoch2.sha256'
        if not receipt.exists():
            self.skipTest('Epoch 2 not frozen yet')
        for line in receipt.read_text().splitlines():
            digest, path = line.split()
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), digest, path)

    def test_epoch2_archives_when_present(self):
        manifest = ROOT / 'evals/epoch2/archives/manifest.json'
        if not manifest.exists():
            self.skipTest('Epoch 2 archives not created yet')
        records = json.loads(manifest.read_text())
        self.assertTrue(records)
        for row in records:
            run = row['run']
            tar_path = ROOT / 'evals/epoch2/archives' / f'{run}.tar.gz'
            self.assertEqual(hashlib.sha256(tar_path.read_bytes()).hexdigest(), row['sha256'])
            with tarfile.open(tar_path) as arc:
                names = arc.getnames()
                self.assertFalse(any(Path(n).name.startswith('events') for n in names))
                self.assertIn(f'{run}/run.json', names)
                if row['status'] == 0 and row.get('arm') != 'parity':
                    self.assertIn(f'{run}/draft.html', names)
                    self.assertIn(f'{run}/feedback.json', names)
                    self.assertIn(f'{run}/feedback.jpg', names)
