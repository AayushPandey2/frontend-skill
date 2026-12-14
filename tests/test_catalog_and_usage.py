# Tests for V2 catalog manifest, resolution, generation audit, and skill integrity
from pathlib import Path
import json
import subprocess
import tempfile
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
        self.assertIn("components_static", proc.stdout)
        self.assertIn("components_animated", proc.stdout)

    def test_resolve_references_returns_top_candidates(self):
        proc = subprocess.run(
            [
                "python3", str(ROOT / "scripts/resolve-references"),
                "--brief", "SaaS landing with billing tabs and card details",
                "--families", "buttons,tabs-segments,cards",
                "--top", "3",
            ],
            capture_output=True, text=True
        )
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        data = json.loads(proc.stdout)
        self.assertEqual(len(data["candidates_by_family"]["buttons"]), 3)
        self.assertEqual(len(data["candidates_by_family"]["tabs-segments"]), 3)
        self.assertEqual(len(data["candidates_by_family"]["cards"]), 3)

    def test_resolve_synonym_ranks_contact_form_above_checkout(self):
        proc = subprocess.run(
            [
                "python3", str(ROOT / "scripts/resolve-references"),
                "--brief", "Editorial monograph with contact inquiry form",
                "--families", "forms",
                "--motion-profile", "quiet",
                "--top", "5",
            ],
            capture_output=True, text=True
        )
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        forms = json.loads(proc.stdout)["candidates_by_family"]["forms"]
        ids = [f["id"] for f in forms]
        self.assertIn("cmp-forms-contact", ids)
        self.assertEqual(forms[0]["id"], "cmp-forms-contact")

    def test_audit_generation_rejects_comment_only_and_missing_fonts(self):
        with tempfile.TemporaryDirectory() as tmp:
            tdir = Path(tmp)
            (tdir / "design-tokens.css").write_text(":root{--ff-bg:#fff;}", encoding="utf-8")
            (tdir / "index.html").write_text("<!-- .ff-but-animated-cta --><button>Plain</button>", encoding="utf-8")
            (tdir / "design-use-manifest.json").write_text(json.dumps({
                "roadmap": "saas-landing",
                "design_tokens_path": "design-tokens.css",
                "components_used": [{
                    "requirement": "Primary CTA",
                    "reference_id": "cmp-buttons-animated-cta",
                    "opened_before_coding": True,
                    "implementation_path": "index.html",
                    "license_notice_preserved": True
                }]
            }), encoding="utf-8")
            proc = subprocess.run(
                ["python3", str(ROOT / "scripts/audit-generation"), str(tdir)],
                capture_output=True, text=True
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("signature selector", proc.stderr)
            self.assertIn("FAIL [Typography]", proc.stderr)

    def test_audit_generation_accepts_complete_saas_landing_with_native_exception(self):
        with tempfile.TemporaryDirectory() as tmp:
            tdir = Path(tmp)
            (tdir / "design-tokens.css").write_text(
                "@import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@700&family=Plus+Jakarta+Sans:wght@400&display=swap');\n"
                ":root { --ff-disp: 'Bricolage Grotesque', sans-serif; --ff-body: 'Plus Jakarta Sans', sans-serif; }\n",
                encoding="utf-8"
            )
            (tdir / "index.html").write_text(
                "<!DOCTYPE html><html><head><link rel='stylesheet' href='design-tokens.css'></head><body>"
                "<!-- Uiverse MIT preserved -->"
                "<nav class='ff-nav-bottom-nav'></nav>"
                "<button class='ff-but-animated-cta'></button>"
                "<div class='ff-tab-boxed'></div>"
                "<article class='ff-car-interactive'></article>"
                "<form class='ff-for-contact'><select><option>US</option></select></form>"
                "</body></html>",
                encoding="utf-8"
            )
            (tdir / "design-use-manifest.json").write_text(json.dumps({
                "roadmap": "saas-landing",
                "design_tokens_path": "design-tokens.css",
                "components_used": [
                    {"requirement": "Nav", "reference_id": "cmp-navigation-primitives-bottom-nav", "opened_before_coding": True, "implementation_path": "index.html", "license_notice_preserved": True},
                    {"requirement": "CTA", "reference_id": "cmp-buttons-animated-cta", "opened_before_coding": True, "implementation_path": "index.html", "license_notice_preserved": True},
                    {"requirement": "Tabs", "reference_id": "cmp-tabs-segments-boxed", "opened_before_coding": True, "implementation_path": "index.html", "license_notice_preserved": True},
                    {"requirement": "Card", "reference_id": "cmp-cards-interactive", "opened_before_coding": True, "implementation_path": "index.html", "license_notice_preserved": True},
                    {"requirement": "Form", "reference_id": "cmp-forms-contact", "opened_before_coding": True, "implementation_path": "index.html", "license_notice_preserved": True},
                    {"requirement": "Region select", "exception": "NATIVE_ORIGINAL", "reason": "Native select preferred", "implementation_path": "index.html"}
                ]
            }), encoding="utf-8")
            proc = subprocess.run(
                ["python3", str(ROOT / "scripts/audit-generation"), str(tdir)],
                capture_output=True, text=True
            )
            self.assertEqual(proc.returncode, 0, msg=proc.stderr + proc.stdout)


if __name__ == "__main__":
    unittest.main()
