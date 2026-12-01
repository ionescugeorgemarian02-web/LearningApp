#!/usr/bin/env python3
"""Compare a LearningApp source entry with a bibliographic record (Crossref or OpenAlex JSON).

Usage:
  python3 -I doi_check.py <source.json> <record.json>
  python3 -I doi_check.py <source.json> --fetch      # tries api.crossref.org; reports NOT RUN if offline

Exit codes: 0 = metadata consistent, 1 = mismatch, 2 = usage error, 3 = NOT RUN (no record available).
Deterministic: normalised title similarity (token Jaccard), exact year (±1 for online-first), first-author surname.
"""
import json, re, sys, unicodedata, urllib.request


def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return re.findall(r"[a-z0-9]+", s)


def from_record(rec):
    m = rec.get("message", rec)
    if "title" in m and isinstance(m["title"], list):  # Crossref
        year = (m.get("issued") or m.get("published") or {}).get("date-parts", [[None]])[0][0]
        first = (m.get("author") or [{}])[0].get("family")
        return m["title"][0] if m["title"] else "", year, first, (m.get("DOI") or "").lower()
    title = m.get("title") or m.get("display_name") or ""  # OpenAlex
    year = m.get("publication_year") or m.get("year")
    auth = m.get("authorships") or m.get("authors") or []
    first = None
    if auth:
        a = auth[0]
        name = a.get("author", {}).get("display_name") if isinstance(a, dict) else a
        first = (name or "").split("(")[0].strip().split(" ")[-1]
    doi = (m.get("doi") or "").lower().replace("https://doi.org/", "")
    return title, year, first, doi


def compare(src, rec):
    title, year, first, doi = from_record(rec)
    problems = []
    a, b = set(norm(src.get("title"))), set(norm(title))
    sim = len(a & b) / max(1, len(a | b))
    if sim < 0.6:
        problems.append(f"titlu diferit (similaritate {sim:.2f}): sursă='{src.get('title')}' vs înregistrare='{title}'")
    if src.get("year") and year and abs(int(src["year"]) - int(year)) > 1:
        problems.append(f"an diferit: {src['year']} vs {year}")
    sa = (src.get("authors") or [""])[0]
    if first and norm(first) and norm(first)[-1] not in norm(sa):
        problems.append(f"primul autor diferit: '{sa}' vs '{first}'")
    if src.get("doi") and doi and src["doi"].lower() != doi:
        problems.append(f"DOI diferit: {src['doi']} vs {doi}")
    return problems, sim


def main(argv):
    if len(argv) != 3:
        print(__doc__); return 2
    src = json.load(open(argv[1], encoding="utf-8"))
    if argv[2] == "--fetch":
        if not src.get("doi"):
            print("NOT RUN: sursa nu are DOI"); return 3
        try:
            with urllib.request.urlopen(f"https://api.crossref.org/works/{src['doi']}", timeout=20) as r:
                rec = json.load(r)
        except Exception as e:  # network policy, offline, 404
            print(f"NOT RUN: nu pot obține înregistrarea Crossref ({e.__class__.__name__}: {e})"); return 3
    else:
        rec = json.load(open(argv[2], encoding="utf-8"))
    problems, sim = compare(src, rec)
    if problems:
        print("NEPOTRIVIRE:\n- " + "\n- ".join(problems)); return 1
    print(f"CONSISTENT (similaritate titlu {sim:.2f})"); return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
