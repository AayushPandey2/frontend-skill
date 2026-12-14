import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = json.loads((ROOT / "references" / "manifest.json").read_text(encoding="utf-8"))
VALID_ANIM_COMP = next(c for c in MANIFEST["components"]["accepted"] if c["id"] == "cmp-buttons-animated-cta")


def _make_site(tmp: Path, *, html: str, instances: list, controls: list = None, extra_du: dict = None):
    ws = tmp / "audit-workspace"
    ws.mkdir(parents=True, exist_ok=True)
    (tmp / "index.html").write_text(html, encoding="utf-8")
    (ws / "brief.json").write_text(json.dumps({"brief_summary": "Negative test", "motion_profile": "expressive"}), encoding="utf-8")
    (ws / "design-concepts.json").write_text(json.dumps({
        "concepts": [
            {"id": "c1", "layout_skeleton": "editorial-split"},
            {"id": "c2", "layout_skeleton": "modular-grid"},
            {"id": "c3", "layout_skeleton": "timeline-rail"},
        ]
    }), encoding="utf-8")
    if controls is None:
        controls = [{"instance": i["instance"], "applicable": True} for i in instances]
    (ws / "ui-inventory.json").write_text(json.dumps({"controls": controls}), encoding="utf-8")
    (ws / "reference-plan.json").write_text(json.dumps({
        "plans": [{"instance": i["instance"], "selected_id": i.get("reference_id")} for i in instances]
    }), encoding="utf-8")
    (ws / "reference-usage.json").write_text(json.dumps({"instances": instances}), encoding="utf-8")
    if extra_du:
        (tmp / "design-use-manifest.json").write_text(json.dumps(extra_du), encoding="utf-8")


class V2NegativeEnforcementTests(unittest.TestCase):
    def test_1_rejects_comment_only_reference_claim(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td)
            _make_site(
                p,
                html="<html><body><!-- .ff-but-animated-cta --><button>Plain</button></body></html>",
                instances=[{
                    "instance": "hero.cta",
                    "reference_id": VALID_ANIM_COMP["id"],
                    "sourcePath": VALID_ANIM_COMP["path"],
                    "sourceHash": VALID_ANIM_COMP["version_hash"],
                    "destination_file": "index.html",
                    "destination_symbol": "ff-but-animated-cta",
                    "selector": ".ff-but-animated-cta",
                    "motion_class": VALID_ANIM_COMP["motion_class"],
                }],
            )
            proc = subprocess.run([sys.executable, str(ROOT / "scripts/verify-usage"), str(p)], capture_output=True, text=True)
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("non-comment", proc.stdout + proc.stderr)

    def test_2_rejects_invalid_component_id(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td)
            _make_site(
                p,
                html="<html><body><button class='ff-fake-btn'>Go</button></body></html>",
                instances=[{
                    "instance": "hero.cta",
                    "reference_id": "cmp-does-not-exist",
                    "sourcePath": "references/components/buttons/cmp-does-not-exist",
                    "sourceHash": "0" * 64,
                    "destination_file": "index.html",
                    "destination_symbol": "ff-fake-btn",
                    "motion_class": "gesture",
                }],
            )
            proc = subprocess.run([sys.executable, str(ROOT / "scripts/verify-usage"), str(p)], capture_output=True, text=True)
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("invalid or unaccepted reference_id", proc.stdout + proc.stderr)

    def test_3_rejects_stale_source_hash(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td)
            _make_site(
                p,
                html="<html><style>.ff-but-animated-cta{transition:transform 150ms ease;}</style><body><button class='ff-but-animated-cta'>Go</button></body></html>",
                instances=[{
                    "instance": "hero.cta",
                    "reference_id": VALID_ANIM_COMP["id"],
                    "sourcePath": VALID_ANIM_COMP["path"],
                    "sourceHash": "deadbeef" * 8,
                    "destination_file": "index.html",
                    "destination_symbol": "ff-but-animated-cta",
                    "selector": ".ff-but-animated-cta",
                    "motion_class": VALID_ANIM_COMP["motion_class"],
                }],
            )
            proc = subprocess.run([sys.executable, str(ROOT / "scripts/verify-usage"), str(p)], capture_output=True, text=True)
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("sourceHash mismatch", proc.stdout + proc.stderr)

    def test_4_rejects_coverage_below_90_percent(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td)
            _make_site(
                p,
                html="<html><style>.ff-but-animated-cta{transition:transform 150ms ease;}</style><body><button class='ff-but-animated-cta'>Go</button></body></html>",
                instances=[{
                    "instance": "hero.cta",
                    "reference_id": VALID_ANIM_COMP["id"],
                    "sourcePath": VALID_ANIM_COMP["path"],
                    "sourceHash": VALID_ANIM_COMP["version_hash"],
                    "destination_file": "index.html",
                    "destination_symbol": "ff-but-animated-cta",
                    "selector": ".ff-but-animated-cta",
                    "motion_class": VALID_ANIM_COMP["motion_class"],
                }],
                controls=[
                    {"instance": "hero.cta", "applicable": True},
                    {"instance": "nav.bar", "applicable": True},
                    {"instance": "hero.tabs", "applicable": True},
                ],
            )
            proc = subprocess.run([sys.executable, str(ROOT / "scripts/verify-usage"), str(p)], capture_output=True, text=True)
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("lacks verified reference-usage", proc.stdout + proc.stderr)

    def test_5_rejects_noop_animated_claim_in_playwright(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td)
            _make_site(
                p,
                html="<!DOCTYPE html><html><head><style>.ff-but-animated-cta{transition:none;}</style></head><body><button id='t' class='ff-but-animated-cta' onclick=\"this.dataset.s='1'\">Static Fake</button></body></html>",
                instances=[{
                    "instance": "hero.cta",
                    "reference_id": VALID_ANIM_COMP["id"],
                    "sourcePath": VALID_ANIM_COMP["path"],
                    "sourceHash": VALID_ANIM_COMP["version_hash"],
                    "destination_file": "index.html",
                    "destination_symbol": "ff-but-animated-cta",
                    "selector": "#t",
                    "trigger_selector": "#t",
                    "target_selector": "#t",
                    "motion_class": "gesture",
                }],
            )
            proc = subprocess.run(["node", str(ROOT / "scripts/audit-motion.mjs"), str(p)], capture_output=True, text=True)
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("REJECTED", proc.stdout + proc.stderr)

    def test_6_rejects_cloned_signature_across_unrelated_briefs(self):
        with tempfile.TemporaryDirectory() as td:
            d1 = Path(td) / "brief-a"
            d2 = Path(td) / "brief-b"
            d1.mkdir()
            d2.mkdir()
            du = {
                "roadmap": "saas-landing",
                "visual_system": {"palette": "pal-technical-blue", "background": "bg-dot-matrix", "typography": "type-neo-grotesk", "layout": "lay-product-led-split"},
                "components_used": [{"reference_id": "cmp-buttons-animated-cta"}],
            }
            for d in (d1, d2):
                (d / "index.html").write_text("<style>:root{--ff-bg:#F4F7FB;--ff-accent:#1D4ED8;}</style>", encoding="utf-8")
                (d / "design-use-manifest.json").write_text(json.dumps(du), encoding="utf-8")
            proc = subprocess.run([sys.executable, str(ROOT / "scripts/compare-benchmarks.py"), "--fail-on-clone", str(d1), str(d2)], capture_output=True, text=True)
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("CLONE DETECTED", proc.stderr)


if __name__ == "__main__":
    unittest.main()
