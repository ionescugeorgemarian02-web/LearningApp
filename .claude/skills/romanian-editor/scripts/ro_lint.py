#!/usr/bin/env python3
"""Deterministic Romanian text linter for LearningApp.

Usage: python3 -I ro_lint.py <file> [--json]
Checks every string in a JSON file, or the whole text of .md/.txt files.
Exit codes: 0 = no errors (warnings allowed), 1 = errors found, 2 = usage/unreadable.
"""
import json, re, sys, unicodedata

CEDILLA = {"ş": "ș", "Ş": "Ș", "ţ": "ț", "Ţ": "Ț"}
MOJIBAKE = re.compile(r"Ã[\u0080-¿]|Å[\u0080-¿]|È[\u0099\u009b]|�")
ANGLICISMS = ["a face sens", "a adresa o problemă", "deadline", "meeting", "task-ul", "taskul", "skill-ul", "skillul",
              "insight", "target", "stakeholder", "follow-up", "empowerment", "accountability", "framework"]
ABSOLUTE = re.compile(r"(?<!\w)(întotdeauna|niciodată|garantat\w*|garanteaz\w*|infailibil\w*|fără excepție|control total|100\s?%)(?!\w)", re.I)
STRAIGHT_QUOTES = re.compile(r'(?<!\w)"[^"\n]{2,}"')


def strings(v, path="$"):
    if isinstance(v, str):
        yield path, v
    elif isinstance(v, dict):
        for k, x in v.items():
            yield from strings(x, f"{path}.{k}")
    elif isinstance(v, list):
        for i, x in enumerate(v):
            yield from strings(x, f"{path}[{i}]")


def lint_text(path, s, out):
    for c, good in CEDILLA.items():
        if c in s:
            out["errors"].append({"path": path, "issue": f"diacritic cu sedilă '{c}' → '{good}'"})
    if unicodedata.normalize("NFC", s) != s:
        out["errors"].append({"path": path, "issue": "text nenormalizat NFC"})
    if MOJIBAKE.search(s):
        out["errors"].append({"path": path, "issue": "caractere corupte (mojibake)"})
    if "  " in s:
        out["warnings"].append({"path": path, "issue": "spații duble"})
    if STRAIGHT_QUOTES.search(s):
        out["warnings"].append({"path": path, "issue": "ghilimele drepte; în proză românească folosește „...”"})
    low = s.lower()
    for a in ANGLICISMS:
        if a in low:
            out["warnings"].append({"path": path, "issue": f"anglicism/calc: '{a}'"})
    m = ABSOLUTE.search(s)
    if m:
        out["warnings"].append({"path": path, "issue": f"formulare absolută: '{m.group(0)}'"})
    for sent in re.split(r"(?<=[.!?])\s+", s):
        n = len(re.findall(r"\w+", sent))
        if n > 35:
            out["warnings"].append({"path": path, "issue": f"propoziție lungă ({n} cuvinte)"})


def main(argv):
    if len(argv) < 2:
        print(__doc__); return 2
    try:
        raw = open(argv[1], "rb").read().decode("utf-8")
    except Exception as e:
        print(f"Nu pot citi fișierul: {e}"); return 2
    out = {"errors": [], "warnings": []}
    if argv[1].endswith(".json"):
        try:
            data = json.loads(raw)
        except json.JSONDecodeError as e:
            print(f"JSON invalid: {e}"); return 2
        for p, s in strings(data):
            if re.search(r"(^|\.)(id|[a-zA-Z]+Id|[a-zA-Z]+Ids\[\d+\]|url|doi)$", p):
                continue
            lint_text(p, s, out)
    else:
        in_fence = False
        for i, line in enumerate(raw.splitlines(), 1):
            if line.strip().startswith("```"):
                in_fence = not in_fence
                continue
            if in_fence or line.startswith("    "):
                continue
            lint_text(f"line {i}", re.sub(r"`[^`]*`", "", line), out)  # inline code is quoted material
    if "--json" in argv:
        print(json.dumps(out, ensure_ascii=False, indent=1))
    else:
        for e in out["errors"]:
            print(f"EROARE {e['path']}: {e['issue']}")
        for w in out["warnings"]:
            print(f"AVERTISMENT {w['path']}: {w['issue']}")
        print(f"{len(out['errors'])} erori, {len(out['warnings'])} avertismente")
    return 1 if out["errors"] else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
