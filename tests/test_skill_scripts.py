"""Positive and negative tests for skill scripts (ro_lint.py, doi_check.py). Synthetic data only."""
import json, os, subprocess, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RO = os.path.join(ROOT, ".claude", "skills", "romanian-editor", "scripts", "ro_lint.py")
DOI = os.path.join(ROOT, ".claude", "skills", "academic-research", "scripts", "doi_check.py")


def run(*args):
    return subprocess.run([sys.executable, "-I", *args], capture_output=True, text=True)


def write(d, name, obj):
    p = os.path.join(d, name)
    with open(p, "w", encoding="utf-8") as f:
        f.write(obj if isinstance(obj, str) else json.dumps(obj, ensure_ascii=False))
    return p


class RoLint(unittest.TestCase):
    def test_clean_text_passes(self):
        with tempfile.TemporaryDirectory() as d:
            p = write(d, "a.json", {"id": "x", "text": "Formulează cererea clar și propune pasul următor."})
            r = run(RO, p, "--json"); self.assertEqual(r.returncode, 0, r.stdout)
            self.assertEqual(json.loads(r.stdout)["errors"], [])

    def test_cedilla_is_error(self):
        with tempfile.TemporaryDirectory() as d:
            p = write(d, "a.json", {"text": "Aceasta este o greşeală de diacritice."})
            r = run(RO, p, "--json"); self.assertEqual(r.returncode, 1)
            self.assertIn("sedilă", r.stdout)

    def test_warnings_do_not_fail(self):
        with tempfile.TemporaryDirectory() as d:
            p = write(d, "a.md", 'Metoda funcționează întotdeauna, are "impact" și un deadline clar.')
            r = run(RO, p, "--json"); self.assertEqual(r.returncode, 0)
            issues = " ".join(w["issue"] for w in json.loads(r.stdout)["warnings"])
            for needle in ("absolută", "ghilimele", "deadline"):
                self.assertIn(needle, issues)

    def test_ids_are_ignored(self):
        with tempfile.TemporaryDirectory() as d:
            p = write(d, "a.json", {"sourceId": "src.deadline-meeting", "text": "Text corect."})
            self.assertEqual(json.loads(run(RO, p, "--json").stdout)["warnings"], [])

    def test_markdown_code_is_ignored(self):
        with tempfile.TemporaryDirectory() as d:
            p = write(d, "a.md", "Regula: `ş ţ` sunt greșite.\n```\nşţ în bloc de cod\n```\nText corect.")
            r = run(RO, p, "--json"); self.assertEqual(r.returncode, 0, r.stdout)
            p2 = write(d, "b.md", "Text greşit în afara codului.")
            self.assertEqual(run(RO, p2).returncode, 1)

    def test_usage(self):
        self.assertEqual(run(RO).returncode, 2)


class DoiCheck(unittest.TestCase):
    SRC = {"title": "Moderate stress enhances immediate and delayed retrieval of educationally relevant material in healthy young men",
           "year": 2012, "authors": ["Almut Hupbach", "Rachel Fieman"], "doi": "10.1037/a0030489"}
    CROSSREF = {"message": {"title": ["Moderate stress enhances immediate and delayed retrieval of educationally relevant material in healthy young men."],
                            "issued": {"date-parts": [[2012, 12]]}, "author": [{"family": "Hupbach"}], "DOI": "10.1037/a0030489"}}

    def test_consistent(self):
        with tempfile.TemporaryDirectory() as d:
            r = run(DOI, write(d, "s.json", self.SRC), write(d, "r.json", self.CROSSREF))
            self.assertEqual(r.returncode, 0, r.stdout)

    def test_wrong_title_year_author(self):
        bad = {"message": {"title": ["A completely different paper about negotiation"], "issued": {"date-parts": [[1999]]},
                           "author": [{"family": "Smith"}], "DOI": "10.1037/a0030489"}}
        with tempfile.TemporaryDirectory() as d:
            r = run(DOI, write(d, "s.json", self.SRC), write(d, "r.json", bad))
            self.assertEqual(r.returncode, 1)
            for needle in ("titlu", "an diferit", "primul autor"):
                self.assertIn(needle, r.stdout)

    def test_openalex_record(self):
        oa = {"title": self.CROSSREF["message"]["title"][0], "publication_year": 2012, "doi": "https://doi.org/10.1037/a0030489",
              "authorships": [{"author": {"display_name": "Almut Hupbach"}}]}
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(run(DOI, write(d, "s.json", self.SRC), write(d, "r.json", oa)).returncode, 0)

    # ---- F3A: missing metadata must be "incomplete verification" (exit 4), never CONSISTENT
    def _run_rec(self, record, src=None):
        with tempfile.TemporaryDirectory() as d:
            return run(DOI, write(d, "s.json", src if src is not None else self.SRC), write(d, "r.json", json.dumps(record)))

    def test_record_without_year_is_incomplete(self):
        rec = json.loads(json.dumps(self.CROSSREF)); del rec["message"]["issued"]
        r = self._run_rec(rec); self.assertEqual(r.returncode, 4, r.stdout); self.assertIn("INCOMPLET", r.stdout); self.assertNotIn("CONSISTENT", r.stdout); self.assertIn("an", r.stdout)

    def test_record_without_author_is_incomplete(self):
        rec = json.loads(json.dumps(self.CROSSREF)); rec["message"]["author"] = []
        r = self._run_rec(rec); self.assertEqual(r.returncode, 4, r.stdout); self.assertIn("primul autor", r.stdout)

    def test_record_with_empty_title_or_not_an_object_is_incomplete(self):
        rec = json.loads(json.dumps(self.CROSSREF)); rec["message"]["title"] = [""]
        self.assertEqual(self._run_rec(rec).returncode, 4)
        for junk in ([], "text", 42, None, {}, {"message": {}}):
            r = self._run_rec(junk); self.assertEqual(r.returncode, 4, (junk, r.stdout, r.stderr)); self.assertNotIn("Traceback", r.stderr)

    def test_source_missing_year_or_authors_is_incomplete(self):
        for patch in ({"year": None}, {"authors": []}, {"title": ""}):
            src = dict(self.SRC); src.update(patch)
            r = self._run_rec(self.CROSSREF, src); self.assertEqual(r.returncode, 4, (patch, r.stdout))

    def test_mismatch_takes_precedence_over_incomplete(self):
        rec = json.loads(json.dumps(self.CROSSREF)); del rec["message"]["issued"]; rec["message"]["title"] = ["Cu totul alt titlu despre altceva"]
        self.assertEqual(self._run_rec(rec).returncode, 1)

    def test_doi_missing_in_record_but_present_in_source_is_incomplete(self):
        rec = json.loads(json.dumps(self.CROSSREF)); del rec["message"]["DOI"]
        r = self._run_rec(rec); self.assertEqual(r.returncode, 4, r.stdout); self.assertIn("DOI", r.stdout)

    def test_unreadable_files_are_usage_errors_not_tracebacks(self):
        with tempfile.TemporaryDirectory() as d:
            bad = write(d, "bad.json", "{nu e json")
            for args in ((DOI, bad, write(d, "r.json", self.CROSSREF)), (DOI, write(d, "s.json", self.SRC), bad), (DOI, os.path.join(d, "lipsa.json"), bad)):
                r = run(*args); self.assertEqual(r.returncode, 2, r.stdout + r.stderr); self.assertNotIn("Traceback", r.stderr)

    def test_fetch_without_doi_is_not_run(self):
        with tempfile.TemporaryDirectory() as d:
            src = dict(self.SRC); src.pop("doi")
            r = run(DOI, write(d, "s.json", src), "--fetch")
            self.assertEqual(r.returncode, 3); self.assertIn("NOT RUN", r.stdout)


if __name__ == "__main__":
    unittest.main()
