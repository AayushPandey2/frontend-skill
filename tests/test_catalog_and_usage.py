# Tests for catalog manifest, retrieval, usage validation, and skill portability
from pathlib import Path
import json
import subprocess
import tempfile
import shutil
import unittest

ROOT = Path(__file__).resolve().parents[1]


class CatalogAndUsageTests(unittest.TestCase):
    def test_validate_catalog_passes(self):
        proc = subprocess.run(
            ["python3", str(ROOT / "scripts/validate-catalog.py")],
            capture_output=True, text=True
        )
        self.assertEqual(proc.returncode, 0, msg=proc.stderr + proc.stdout)
        self.assertIn("components_accepted", proc.stdout)

    def test_retrieve_references_returns_top_candidates(self):
        proc = subprocess.run(
            [
                "python3", str(ROOT / "scripts/retrieve-references.py"),
                "--brief", "SaaS landing with billing tabs and pricing",
                "--direction", "product-led",
                "--families", "buttons,tabs-segments,cards",
                "--top", "3",
            ],
            capture_output=True, text=True
        )
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        data = json.loads(proc.stdout)
        self.assertEqual(len(data["candidates_by_family"]["buttons"]), 3)
        self.assertEqual(len(data["candidates_by_family"]["tabs-segments"]), 3)
        self.assertEqual(data["visual_system"]["direction"]["id"], "dir-product-led")

    def test_retrieve_synonym_ranks_contact_form_above_checkout(self):
        proc = subprocess.run(
            [
                "python3", str(ROOT / "scripts/retrieve-references.py"),
                "--brief", "SaaS landing page with request-demo form and inquiry",
                "--direction", "product-led",
                "--families", "forms",
                "--top", "3",
            ],
            capture_output=True, text=True
        )
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        forms = json.loads(proc.stdout)["candidates_by_family"]["forms"]
        self.assertEqual(forms[0]["id"], "cmp-forms-contact")
        self.assertGreater(forms[0]["score_retrieval"], forms[1]["score_retrieval"])

    def test_usage_check_rejects_comment_only_claims(self):
        with tempfile.TemporaryDirectory() as tmp:
            tdir = Path(tmp)
            # Contains only a HTML comment claiming ID, without actual .ff-but-primary selector or code
            (tdir / "index.html").write_text("<!-- cmp-buttons-primary --><button>Plain</button>", encoding="utf-8")
            (tdir / "design-use-manifest.json").write_text(json.dumps({
                "components_used": [{
                    "requirement": "Primary CTA",
                    "reference_id": "cmp-buttons-primary",
                    "opened_before_coding": True,
                    "implementation_path": "index.html",
                    "license_notice_preserved": True
                }]
            }), encoding="utf-8")
            proc = subprocess.run(
                ["python3", str(ROOT / "scripts/check-reference-usage.py"), str(tdir)],
                capture_output=True, text=True
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("signature selector", proc.stderr)

    def test_usage_check_accepts_genuine_implementation(self):
        with tempfile.TemporaryDirectory() as tmp:
            tdir = Path(tmp)
            (tdir / "index.html").write_text(
                '<div class="ff-but-primary"><button type="button" class="ff-but-primary__b">Deploy</button></div>',
                encoding="utf-8"
            )
            (tdir / "design-use-manifest.json").write_text(json.dumps({
                "components_used": [{
                    "requirement": "Primary CTA",
                    "reference_id": "cmp-buttons-primary",
                    "opened_before_coding": True,
                    "implementation_path": "index.html",
                    "license_notice_preserved": True
                }]
            }), encoding="utf-8")
            proc = subprocess.run(
                ["python3", str(ROOT / "scripts/check-reference-usage.py"), str(tdir)],
                capture_output=True, text=True
            )
            self.assertEqual(proc.returncode, 0, msg=proc.stderr)

    def test_usage_check_accepts_native_original_exception(self):
        with tempfile.TemporaryDirectory() as tmp:
            tdir = Path(tmp)
            (tdir / "index.html").write_text("<label>Region <select><option>eu-west</option></select></label>", encoding="utf-8")
            (tdir / "design-use-manifest.json").write_text(json.dumps({
                "components_used": [{
                    "requirement": "Native region select",
                    "exception": "NATIVE_ORIGINAL",
                    "reason": "Standard native <select> provides superior OS accessibility",
                    "implementation_path": "index.html"
                }]
            }), encoding="utf-8")
            proc = subprocess.run(
                ["python3", str(ROOT / "scripts/check-reference-usage.py"), str(tdir)],
                capture_output=True, text=True
            )
            self.assertEqual(proc.returncode, 0, msg=proc.stderr)


if __name__ == "__main__":
    unittest.main()
