"""Positive and negative tests for tools/legacy_kb_audit.py using synthetic data only.
Run: python3 -I -m unittest discover -s tests -p 'test_*.py'
"""
import json, os, subprocess, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPT = os.path.join(ROOT, "tools", "legacy_kb_audit.py")
SCHEMA = {"$schema": "https://json-schema.org/draft/2020-12/schema", "$defs": {
    "concept_record": {"type": "object", "required": ["id", "related_concept_ids"], "properties": {"id": {"type": "string"}, "related_concept_ids": {"type": "array"}}},
    "simulation_record": {"type": "object", "required": ["id", "start_node_id", "nodes"]},
    "lesson_record": {"type": "object", "required": ["id"]},
}}


def build(tmp, concepts, sims=None, lessons=None, raw_extra=None):
    os.makedirs(os.path.join(tmp, "_root")); os.makedirs(os.path.join(tmp, "concepts"))
    json.dump(SCHEMA, open(os.path.join(tmp, "_root", "abcdefgh__schema.json"), "w"))
    json.dump({"concept_count": len(concepts), "concepts": concepts}, open(os.path.join(tmp, "concepts", "c.json"), "w"), ensure_ascii=False)
    if sims is not None:
        os.makedirs(os.path.join(tmp, "simulations"))
        json.dump({"simulations": sims}, open(os.path.join(tmp, "simulations", "s.json"), "w"))
    if lessons is not None:
        os.makedirs(os.path.join(tmp, "lessons"))
        json.dump({"lessons": lessons}, open(os.path.join(tmp, "lessons", "l.json"), "w"), ensure_ascii=False)
    for name, data in (raw_extra or {}).items():
        open(os.path.join(tmp, "concepts", name), "wb").write(data)


def run(tmp):
    out = os.path.join(tmp, "..", os.path.basename(tmp) + "-report.json")
    p = subprocess.run([sys.executable, "-I", SCRIPT, tmp, "--out", out], capture_output=True, text=True)
    assert p.returncode == 0, p.stderr
    return json.load(open(out, encoding="utf-8"))


class LegacyAuditTests(unittest.TestCase):
    def test_clean_kb_has_no_defects(self):
        with tempfile.TemporaryDirectory() as t:
            kb = os.path.join(t, "kb")
            build(kb, [{"id": "con-a", "related_concept_ids": ["con-b"]}, {"id": "con-b", "related_concept_ids": []}])
            r = run(kb)
            self.assertEqual(r["summary"]["dangling_refs"], 0)
            self.assertEqual(r["summary"]["conflicting_versions"], 0)
            try:
                import jsonschema  # noqa: F401
                self.assertEqual(r["schema"]["status"], "RUN")
                self.assertEqual(r["schema"]["records_failed"], 0)
            except ImportError:
                self.assertEqual(r["schema"]["status"], "NOT RUN")  # never reported as passed
            self.assertEqual(r["summary"]["encoding_issues"], 0)

    def test_detects_dangling_reference(self):
        with tempfile.TemporaryDirectory() as t:
            kb = os.path.join(t, "kb"); build(kb, [{"id": "con-a", "related_concept_ids": ["con-missing"]}])
            r = run(kb)
            self.assertEqual(r["summary"]["dangling_refs"], 1)
            self.assertEqual(r["dangling_refs"][0]["missing"], "con-missing")

    def test_detects_conflicting_versions_and_bad_count(self):
        with tempfile.TemporaryDirectory() as t:
            kb = os.path.join(t, "kb")
            build(kb, [{"id": "con-a", "related_concept_ids": []}],
                  raw_extra={"d.json": json.dumps({"concept_count": 5, "concepts": [{"id": "con-a", "related_concept_ids": ["con-a"], "x": 1}]}).encode()})
            r = run(kb)
            self.assertEqual(r["summary"]["conflicting_versions"], 1)
            self.assertTrue(any("declared concept_count=5" in e["issue"] for e in r["encoding"]))

    def test_detects_encoding_problems(self):
        with tempfile.TemporaryDirectory() as t:
            kb = os.path.join(t, "kb")
            build(kb, [{"id": "con-a", "related_concept_ids": []}],
                  raw_extra={"bad.json": b"\xff\xfe not utf8", "syntax.json": b"{\"a\": }", "ced.json": json.dumps({"concepts": [{"id": "con-z", "related_concept_ids": [], "t": "şi"}]}, ensure_ascii=False).encode("utf-8")})
            r = run(kb)
            issues = " | ".join(e["issue"] for e in r["encoding"])
            self.assertIn("invalid UTF-8", issues); self.assertIn("JSON syntax", issues); self.assertIn("cedilla", issues)

    def test_simulation_graph_defects(self):
        with tempfile.TemporaryDirectory() as t:
            kb = os.path.join(t, "kb")
            sim = {"id": "sim-1", "start_node_id": "n1", "nodes": [
                {"node_id": "n1", "is_terminal": False, "choices": [{"next_node_id": "n2"}, {"next_node_id": "ghost"}]},
                {"node_id": "n2", "is_terminal": True, "choices": [{"next_node_id": None}]},
                {"node_id": "n3", "is_terminal": True, "choices": []}]}
            build(kb, [{"id": "con-a", "related_concept_ids": []}], sims=[sim])
            issues = " | ".join(run(kb)["simulation_graph"][0]["issues"])
            self.assertIn("ghost dangling", issues); self.assertIn("terminal but has choices", issues); self.assertIn("unreachable", issues)

    def test_absolute_language_flagged(self):
        with tempfile.TemporaryDirectory() as t:
            kb = os.path.join(t, "kb")
            build(kb, [{"id": "con-a", "related_concept_ids": [], "text": "Metoda funcționează întotdeauna și garantează succesul."}])
            r = run(kb)
            self.assertGreaterEqual(r["summary"]["absolute_term_hits"], 2)


if __name__ == "__main__":
    unittest.main()
