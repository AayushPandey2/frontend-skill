import shutil
import subprocess
import sys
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
        svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><rect width="120" height="80"/></svg>'
        self.assertEqual(list(v.svg_errors(svg,artwork=False)), [])
        self.assertTrue(list(v.svg_errors(svg)))
        self.assertTrue(list(v.svg_errors(svg.replace('<rect','<rect onclick="x()"'),artwork=False)))


class RepositoryIntegrity(unittest.TestCase):
    def test_validate_cli_passes(self):
        proc = subprocess.run([sys.executable, str(v.ROOT / "scripts/validate.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, msg=proc.stderr + proc.stdout)
        self.assertIn("Validation passed", proc.stdout)

    def test_laboratory_ui_lint_clean(self):
        errors, count = v.lint_ui(v.ROOT / "references/laboratory")
        self.assertEqual(errors, [])
        self.assertGreaterEqual(count, 24)

    def test_animated_svg_assets_complete(self):
        svgs = list((v.ROOT / "references/assets").glob("*/*.svg"))
        self.assertEqual(len(svgs), 15)
        for svg in svgs:
            self.assertEqual(list(v.svg_errors(svg.read_text(encoding="utf-8"), artwork=True)), [], msg=str(svg))
