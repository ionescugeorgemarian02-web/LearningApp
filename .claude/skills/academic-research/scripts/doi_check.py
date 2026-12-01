#!/usr/bin/env python3
"""Compare a LearningApp source entry with a bibliographic record (Crossref or OpenAlex JSON).

Usage:
  python3 -I doi_check.py <source.json> <record.json>
  python3 -I doi_check.py <source.json> --fetch      # tries api.crossref.org; reports NOT RUN if offline

Exit codes:
  0 = CONSISTENT: title, year and first author were all present on both sides and agree (DOI too, when the source has one)
  1 = NEPOTRIVIRE: at least one compared field is present on both sides and differs
  2 = usage error or unreadable/invalid JSON file
  3 = NOT RUN: no record could be obtained (offline, no DOI for --fetch)
  4 = INCOMPLET: a compared field is missing on either side, so consistency could not be established
A mismatch (1) takes precedence over incompleteness (4). "Consistent" is never reported on partial evidence.
"""
import json, re, sys, unicodedata, urllib.request


def norm(s):
    s = unicodedata.normalize("NFKD", s if isinstance(s, str) else "").encode("ascii", "ignore").decode().lower()
    return re.findall(r"[a-z0-9]+", s)


def text(v):
    return v.strip() if isinstance(v, str) and v.strip() else None


def year_of(v):
    try:
        y = int(v)
        return y if -800 <= y <= 2100 else None
    except (TypeError, ValueError):
        return None


def _first(seq):
    return seq[0] if isinstance(seq, list) and seq else None


def from_record(rec):
    """Return {'title','year','first','doi'} with None for every value that is absent or unusable. Never raises."""
    out = {"title": None, "year": None, "first": None, "doi": None}
    m = rec.get("message", rec) if isinstance(rec, dict) else None
    if not isinstance(m, dict):
        return out
    try:
        if isinstance(m.get("title"), list):  # Crossref
            out["title"] = text(_first(m["title"]))
            dp = _first(_first(((m.get("issued") or m.get("published") or {}) if isinstance(m.get("issued") or m.get("published") or {}, dict) else {}).get("date-parts")))
            out["year"] = year_of(dp)
            a = _first(m.get("author"))
            out["first"] = text(a.get("family") if isinstance(a, dict) else None)
            out["doi"] = text(m.get("DOI"))
        else:  # OpenAlex
            out["title"] = text(m.get("title")) or text(m.get("display_name"))
            out["year"] = year_of(m.get("publication_year") or m.get("year"))
            a = _first(m.get("authorships") or m.get("authors"))
            name = None
            if isinstance(a, dict):
                au = a.get("author")
                name = au.get("display_name") if isinstance(au, dict) else None
            elif isinstance(a, str):
                name = a
            name = text(name)
            out["first"] = text(name.split("(")[0].strip().split(" ")[-1]) if name else None
            doi = text(m.get("doi"))
            out["doi"] = doi.lower().replace("https://doi.org/", "") if doi else None
    except Exception:  # unexpected shape: treat the whole record as unusable rather than crash or guess
        return {"title": None, "year": None, "first": None, "doi": None}
    if out["doi"]:
        out["doi"] = out["doi"].lower()
    return out


def from_source(src):
    if not isinstance(src, dict):
        return {"title": None, "year": None, "first": None, "doi": None}
    authors = src.get("authors")
    return {"title": text(src.get("title")), "year": year_of(src.get("year")), "first": text(_first(authors)) if isinstance(authors, list) else None,
            "doi": text(src.get("doi")).lower() if text(src.get("doi")) else None}


LABELS = {"title": "titlu", "year": "an", "first": "primul autor", "doi": "DOI"}


def compare(src, rec):
    """Returns (mismatches, missing, similarity). `missing` lists '<câmp> (sursă|înregistrare)'."""
    s, r = from_source(src), from_record(rec)
    mismatches, missing, sim = [], [], None
    fields = ["title", "year", "first"] + (["doi"] if s["doi"] else [])
    for f in fields:
        if s[f] is None:
            missing.append(f"{LABELS[f]} (sursă)")
        if r[f] is None:
            missing.append(f"{LABELS[f]} (înregistrare)")
    if s["title"] and r["title"]:
        a, b = set(norm(s["title"])), set(norm(r["title"]))
        sim = len(a & b) / max(1, len(a | b))
        if sim < 0.6:
            mismatches.append(f"titlu diferit (similaritate {sim:.2f}): sursă='{s['title']}' vs înregistrare='{r['title']}'")
    if s["year"] is not None and r["year"] is not None and abs(s["year"] - r["year"]) > 1:
        mismatches.append(f"an diferit: {s['year']} vs {r['year']}")
    if s["first"] and r["first"]:
        n = norm(r["first"])
        if n and n[-1] not in norm(s["first"]):
            mismatches.append(f"primul autor diferit: '{s['first']}' vs '{r['first']}'")
    if s["doi"] and r["doi"] and s["doi"] != r["doi"]:
        mismatches.append(f"DOI diferit: {s['doi']} vs {r['doi']}")
    return mismatches, missing, sim


_FAILED = object()  # distinct from a valid JSON `null`


def load(path, what):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        print(f"EROARE: fișierul {what} nu există: {path}")
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as e:
        print(f"EROARE: {what} nu poate fi citit ca JSON valid ({e.__class__.__name__}): {path}")
    return _FAILED


def main(argv):
    if len(argv) != 3:
        print(__doc__); return 2
    src = load(argv[1], "sursa")
    if src is _FAILED:
        return 2
    if argv[2] == "--fetch":
        if not isinstance(src, dict) or not text(src.get("doi")):
            print("NOT RUN: sursa nu are DOI"); return 3
        try:
            with urllib.request.urlopen(f"https://api.crossref.org/works/{src['doi']}", timeout=20) as r:
                rec = json.load(r)
        except Exception as e:  # network policy, offline, 404
            print(f"NOT RUN: nu pot obține înregistrarea Crossref ({e.__class__.__name__}: {e})"); return 3
    else:
        rec = load(argv[2], "înregistrarea")
        if rec is _FAILED:
            return 2
    mismatches, missing, sim = compare(src, rec)
    if mismatches:
        print("NEPOTRIVIRE:\n- " + "\n- ".join(mismatches))
        if missing:
            print("(în plus, verificare incompletă: lipsesc " + ", ".join(missing) + ")")
        return 1
    if missing:
        print("VERIFICARE INCOMPLETĂ: consistența nu a putut fi stabilită; lipsesc: " + ", ".join(missing) + ".")
        return 4
    print(f"CONSISTENT (similaritate titlu {sim:.2f}; titlu, an, primul autor" + (", DOI" if from_source(src)["doi"] else "") + " verificate)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
