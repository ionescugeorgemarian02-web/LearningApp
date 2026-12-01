#!/usr/bin/env python3
"""Deterministic, read-only audit of the legacy Gemini "KnowledgeBase-v2" export.

Usage:
    python3 -I tools/legacy_kb_audit.py <kb_dir> [--out report.json]

<kb_dir> must contain the Drive folder layout (sources/, concepts/, evidence/,
cross_references/, competencies/, curriculum/, lessons/, assessments/,
flashcards/, simulations/, practical_missions/, evaluation_rubrics/) and the
root schema.json (in <kb_dir>/_root/ or <kb_dir>/). File names may carry a
"<drive-id-prefix>__" prefix.

The script never writes into <kb_dir>. It reports facts only; it does not
decide whether a claim is true. Exit code: 0 = ran, 2 = bad usage.
Requires the `jsonschema` package (Draft 2020-12 support) for schema checks;
without it, schema checks are reported as NOT RUN, never as passed.
"""
import json, os, re, sys, unicodedata, hashlib, itertools, collections

COLLECTIONS = {  # folder -> (array key, $defs record type, entity kind)
    "sources": ("sources", "source_record", "source"),
    "concepts": ("concepts", "concept_record", "concept"),
    "evidence": ("claims", "evidence_claim_record", "evidence"),
    "cross_references": ("cross_references", "cross_reference_record", "xref"),
    "competencies": ("competencies", "competency_record", "competency"),
    "curriculum": ("modules", "curriculum_module_record", "module"),
    "lessons": ("lessons", "lesson_record", "lesson"),
    "assessments": ("assessments", "assessment_item_record", "assessment"),
    "flashcards": ("flashcards", "flashcard_record", "flashcard"),
    "simulations": ("simulations", "simulation_record", "simulation"),
    "practical_missions": ("missions", "practical_mission_record", "mission"),
    "evaluation_rubrics": ("rubrics", "evaluation_rubric_record", "rubric"),
}
# Words that signal absolute / overclaiming statements in Romanian prose.
ABSOLUTE = [r"\bîntotdeauna\b", r"\bniciodată\b", r"\bgarantat\w*\b", r"\bgaranteaz\w*\b",
            r"\bdovedit științific\b", r"\bștiința a demonstrat\b", r"\b100\s?%", r"\btoți oamenii\b",
            r"\bfără excepție\b", r"\bin mod garantat\b", r"\binfailibil\w*\b", r"\belimin\w* complet\b",
            r"\bcontrol total\b", r"\bsigur va\b", r"\bmereu\b"]
VAGUE_EVIDENCE = [r"\bstudiile arată\b", r"\bcercetările arată\b", r"\bcercetările demonstrează\b",
                  r"\bstudiile demonstrează\b", r"\bse știe că\b", r"\bexperții spun\b", r"\bneuroștiința\w*\b"]
CEDILLA = {"ş": "ș", "Ş": "Ș", "ţ": "ț", "Ţ": "Ț"}
MOJIBAKE = re.compile(r"Ã[\u0080-¿]|Å[\u0080-¿]|È[\u0099\u009b]|�")
PERCENT = re.compile(r"\b\d{1,3}(?:[.,]\d+)?\s?%")


def strip_prefix(name):
    m = re.match(r"^[A-Za-z0-9_-]{8}__(.+)$", name)
    return m.group(1) if m else name


def walk_strings(v, path="$"):
    if isinstance(v, str):
        yield path, v
    elif isinstance(v, dict):
        for k, x in v.items():
            yield from walk_strings(x, f"{path}.{k}")
    elif isinstance(v, list):
        for i, x in enumerate(v):
            yield from walk_strings(x, f"{path}[{i}]")


def canon(v):
    return hashlib.sha256(json.dumps(v, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]


def find_cycles(graph):
    """Return list of cycles (as node lists) in a directed graph dict[node]->iterable."""
    color, stack, cycles = {}, [], []
    def dfs(n):
        color[n] = 1; stack.append(n)
        for m in graph.get(n, ()):
            if color.get(m) == 1:
                cycles.append(stack[stack.index(m):] + [m])
            elif color.get(m) is None and m in graph:
                dfs(m)
        stack.pop(); color[n] = 2
    for n in list(graph):
        if color.get(n) is None:
            dfs(n)
    return cycles


def shingles(text, k=8):
    w = re.findall(r"\w+", text.lower())
    return {" ".join(w[i:i + k]) for i in range(max(0, len(w) - k + 1))}


def main(argv):
    if len(argv) < 2 or not os.path.isdir(argv[1]):
        print(__doc__); return 2
    root = argv[1]
    out = argv[argv.index("--out") + 1] if "--out" in argv else None
    R = {"files": [], "encoding": [], "schema": {"status": "NOT RUN", "errors": []},
         "ids": {}, "duplicates": [], "conflicting_versions": [], "dangling_refs": [],
         "cycles": [], "simulation_graph": [], "curriculum": {}, "text": {}, "sources": {},
         "meta_reports": []}

    schema_path = next((p for p in (os.path.join(root, "_root"), root) if os.path.isdir(p)
                        and any(strip_prefix(f) == "schema.json" for f in os.listdir(p))), None)
    schema = None
    if schema_path:
        fn = next(f for f in os.listdir(schema_path) if strip_prefix(f) == "schema.json")
        schema = json.load(open(os.path.join(schema_path, fn), encoding="utf-8"))
    try:
        import jsonschema
        from jsonschema import Draft202012Validator
        have_js = schema is not None
    except ImportError:
        have_js = False

    records = collections.defaultdict(list)   # kind -> [(file, record)]
    raw_docs = {}
    for folder in sorted(os.listdir(root)):
        fdir = os.path.join(root, folder)
        if not os.path.isdir(fdir):
            continue
        for fn in sorted(os.listdir(fdir)):
            p = os.path.join(fdir, fn); rel = f"{folder}/{fn}"
            raw = open(p, "rb").read()
            info = {"file": rel, "bytes": len(raw), "bom": raw.startswith(b"\xef\xbb\xbf")}
            try:
                txt = raw.decode("utf-8")
            except UnicodeDecodeError as e:
                info["utf8"] = False; R["files"].append(info); R["encoding"].append({"file": rel, "issue": f"invalid UTF-8: {e}"}); continue
            info["utf8"] = True
            if unicodedata.normalize("NFC", txt) != txt:
                R["encoding"].append({"file": rel, "issue": "text not NFC-normalized"})
            ced = sum(txt.count(c) for c in CEDILLA)
            if ced:
                R["encoding"].append({"file": rel, "issue": f"{ced} cedilla diacritics (ş/ţ) instead of comma-below (ș/ț)"})
            if MOJIBAKE.search(txt):
                R["encoding"].append({"file": rel, "issue": "possible mojibake / replacement characters"})
            try:
                doc = json.loads(txt)
            except json.JSONDecodeError as e:
                info["json"] = False; R["files"].append(info); R["encoding"].append({"file": rel, "issue": f"JSON syntax: {e}"}); continue
            info["json"] = True; raw_docs[rel] = doc
            spec = COLLECTIONS.get(folder)
            arr_key = None
            if spec and isinstance(doc, dict):
                arr_key = spec[0] if spec[0] in doc else next((k for k, v in doc.items() if isinstance(v, list) and v and isinstance(v[0], dict) and "id" in v[0]), None)
            if spec and arr_key:
                kind = spec[2]
                # evidence files may sit in another folder by mistake: detect by key
                if arr_key == "claims": kind = "evidence"
                items = doc[arr_key]; info["kind"] = kind; info["records"] = len(items)
                for k in ("concept_count", "lesson_count", "source_count", "evidence_count", "competency_count", "flashcard_count", "simulation_count", "mission_count", "rubric_count", "assessment_count", "cross_reference_count"):
                    if k in doc and doc[k] != len(items):
                        R["encoding"].append({"file": rel, "issue": f"declared {k}={doc[k]} but array has {len(items)}"})
                for it in items:
                    records[kind].append((rel, it))
            elif folder == "_root" or not spec:
                info["kind"] = "meta"
                if isinstance(doc, dict) and any(k in doc for k in ("overall_passed", "jsonschema_library_used", "metrics_snapshot")):
                    R["meta_reports"].append({"file": rel, **{k: doc.get(k) for k in ("validated_at", "last_updated", "jsonschema_library_used", "programmatic_execution_performed", "overall_passed", "overall_status")} })
            R["files"].append(info)

    # --- schema validation per record
    kind_to_def = {v[2]: v[1] for v in COLLECTIONS.values()}
    if have_js:
        R["schema"] = {"status": "RUN", "validator": "jsonschema Draft 2020-12", "errors": [], "records_checked": 0, "records_failed": 0}
        for kind, rows in records.items():
            sub = {"$schema": "https://json-schema.org/draft/2020-12/schema", "$defs": schema["$defs"], "$ref": f"#/$defs/{kind_to_def[kind]}"}
            v = Draft202012Validator(sub)
            for rel, rec in rows:
                R["schema"]["records_checked"] += 1
                errs = sorted(v.iter_errors(rec), key=lambda e: list(e.absolute_path))
                if errs:
                    R["schema"]["records_failed"] += 1
                    for e in errs[:5]:
                        R["schema"]["errors"].append({"file": rel, "id": rec.get("id") if isinstance(rec, dict) else None,
                                                      "path": "/".join(map(str, e.absolute_path)), "error": e.message[:240]})
    else:
        R["schema"]["reason"] = "jsonschema package or schema.json unavailable"

    # --- id registry, duplicates, conflicting versions
    reg = {}
    for kind, rows in records.items():
        by = collections.defaultdict(list)
        for rel, rec in rows:
            if isinstance(rec, dict) and isinstance(rec.get("id"), str):
                by[rec["id"]].append((rel, canon(rec)))
            else:
                R["duplicates"].append({"kind": kind, "file": rel, "issue": "record without string id"})
        reg[kind] = set(by)
        R["ids"][kind] = {"records": len(rows), "unique_ids": len(by)}
        for i, occ in by.items():
            if len(occ) > 1:
                hashes = {h for _, h in occ}
                (R["conflicting_versions"] if len(hashes) > 1 else R["duplicates"]).append(
                    {"kind": kind, "id": i, "files": sorted({f for f, _ in occ}), "distinct_versions": len(hashes)})

    # --- referential integrity
    def ref(kind_from, rel, rid, field, target_kind, value):
        if value is None:
            return
        vals = value if isinstance(value, list) else [value]
        for x in vals:
            if isinstance(x, str) and x not in reg.get(target_kind, set()):
                R["dangling_refs"].append({"from": kind_from, "id": rid, "file": rel, "field": field, "target_kind": target_kind, "missing": x})

    def srcrefs(kind, rel, rid, refs):
        for r in refs or []:
            if isinstance(r, dict):
                ref(kind, rel, rid, "source_references.source_id", "source", r.get("source_id"))

    for rel, c in records["concept"]:
        ref("concept", rel, c.get("id"), "related_concept_ids", "concept", c.get("related_concept_ids"))
        ref("concept", rel, c.get("id"), "prerequisite_competency_ids", "competency", c.get("prerequisite_competency_ids"))
        srcrefs("concept", rel, c.get("id"), c.get("source_references"))
    for rel, e in records["evidence"]:
        ref("evidence", rel, e.get("id"), "concept_ids", "concept", e.get("concept_ids")); srcrefs("evidence", rel, e.get("id"), e.get("source_references"))
    for rel, x in records["xref"]:
        ref("xref", rel, x.get("id"), "concept_ids", "concept", x.get("concept_ids")); ref("xref", rel, x.get("id"), "source_ids", "source", x.get("source_ids"))
    comp_graph, mod_graph = {}, {}
    for rel, c in records["competency"]:
        ref("competency", rel, c.get("id"), "prerequisite_competency_ids", "competency", c.get("prerequisite_competency_ids"))
        ref("competency", rel, c.get("id"), "concept_ids", "concept", c.get("concept_ids"))
        comp_graph[c.get("id")] = c.get("prerequisite_competency_ids") or []
    planned_lessons = {}
    for rel, m in records["module"]:
        mid = m.get("id")
        for f, t in (("target_competency_ids", "competency"), ("prerequisite_module_ids", "module"), ("mandatory_concept_ids", "concept"),
                     ("initial_assessment_id", "assessment"), ("final_assessment_id", "assessment")):
            ref("module", rel, mid, f, t, m.get(f))
        mod_graph[mid] = m.get("prerequisite_module_ids") or []
        for lid in m.get("lesson_ids") or []:
            planned_lessons[lid] = (rel, mid)
    for rel, l in records["lesson"]:
        lid = l.get("id")
        ref("lesson", rel, lid, "module_id", "module", l.get("module_id")); ref("lesson", rel, lid, "concept_ids", "concept", l.get("concept_ids"))
        ref("lesson", rel, lid, "real_world_mission_id", "mission", l.get("real_world_mission_id")); srcrefs("lesson", rel, lid, l.get("source_references"))
        sims = [s for s in (l.get("conversation_simulations") or []) if isinstance(s, str) and re.match(r"^sim-[a-z0-9-]+$", s)]
        ref("lesson", rel, lid, "conversation_simulations", "simulation", sims)
        for sc in l.get("decision_scenarios") or []:
            if isinstance(sc, str):
                R.setdefault("scenario_shape", collections.Counter())["plain_text_no_choices"] += 1
            elif isinstance(sc, dict):
                R.setdefault("scenario_shape", collections.Counter())["object_with_choices" if sc.get("choices") or sc.get("options") else "object_no_choices"] += 1
    for rel, a in records["assessment"]:
        ref("assessment", rel, a.get("id"), "competency_ids", "competency", a.get("competency_ids")); ref("assessment", rel, a.get("id"), "concept_ids", "concept", a.get("concept_ids"))
        ref("assessment", rel, a.get("id"), "rubric_id", "rubric", a.get("rubric_id"))
        opts, ans = a.get("options") or [], a.get("expected_answer_indices") or []
        if any((not isinstance(i, int)) or i < 0 or i >= len(opts) for i in ans):
            R["dangling_refs"].append({"from": "assessment", "id": a.get("id"), "file": rel, "field": "expected_answer_indices", "missing": "index out of range"})
    for rel, f in records["flashcard"]:
        ref("flashcard", rel, f.get("id"), "concept_id", "concept", f.get("concept_id")); ref("flashcard", rel, f.get("id"), "competency_ids", "competency", f.get("competency_ids")); ref("flashcard", rel, f.get("id"), "source_id", "source", f.get("source_id"))
    for rel, s in records["simulation"]:
        sid = s.get("id")
        ref("simulation", rel, sid, "competency_ids", "competency", s.get("competency_ids")); ref("simulation", rel, sid, "concept_ids", "concept", s.get("concept_ids")); srcrefs("simulation", rel, sid, s.get("source_references"))
        nodes = {n.get("node_id"): n for n in s.get("nodes") or [] if isinstance(n, dict)}
        issues = []
        if s.get("start_node_id") not in nodes: issues.append("start_node_id missing")
        for n in nodes.values():
            for ch in n.get("choices") or []:
                nx = ch.get("next_node_id")
                if nx is not None and nx not in nodes: issues.append(f"{n.get('node_id')}->{nx} dangling")
            if n.get("is_terminal") and n.get("choices"): issues.append(f"{n.get('node_id')} terminal but has choices")
            if not n.get("is_terminal") and not n.get("choices"): issues.append(f"{n.get('node_id')} dead end (non-terminal, no choices)")
        seen, todo = set(), [s.get("start_node_id")]
        while todo:
            x = todo.pop()
            if x in seen or x not in nodes: continue
            seen.add(x); todo += [c.get("next_node_id") for c in nodes[x].get("choices") or []]
        unreachable = sorted(set(nodes) - seen)
        if unreachable: issues.append(f"unreachable nodes: {unreachable}")
        terminals = [n for n in nodes.values() if n.get("is_terminal")]
        R["simulation_graph"].append({"id": sid, "file": rel, "nodes": len(nodes), "terminals": len(terminals), "issues": issues})
    for rel, m in records["mission"]:
        ref("mission", rel, m.get("id"), "competency_ids", "competency", m.get("competency_ids")); ref("mission", rel, m.get("id"), "concept_ids", "concept", m.get("concept_ids"))

    R["cycles"] = [{"graph": "competency_prerequisites", "cycle": c} for c in find_cycles(comp_graph)] + \
                  [{"graph": "module_prerequisites", "cycle": c} for c in find_cycles(mod_graph)]

    # --- curriculum completeness
    materialized = reg.get("lesson", set())
    R["curriculum"] = {"modules": len(reg.get("module", set())), "planned_lesson_ids": len(planned_lessons),
                       "materialized_lessons": len(materialized),
                       "planned_not_materialized": sorted(set(planned_lessons) - materialized),
                       "materialized_not_planned": sorted(materialized - set(planned_lessons))}

    # --- text heuristics over lesson/concept prose
    stats = collections.Counter(); hits = collections.defaultdict(list); pct = []
    lens = []
    shingle_index = {}
    for kind in ("lesson", "concept", "evidence", "simulation", "mission", "flashcard", "assessment"):
        for rel, rec in records[kind]:
            rid = rec.get("id") if isinstance(rec, dict) else None
            words = 0
            for path, s in walk_strings(rec):
                if path.endswith(("id", "_id", "ids]")) or re.search(r"_ids\[\d+\]$", path):
                    continue
                words += len(re.findall(r"\w+", s))
                low = s.lower()
                for pat in ABSOLUTE:
                    for m in re.finditer(pat, low):
                        stats["absolute"] += 1; hits["absolute"].append({"kind": kind, "id": rid, "path": path, "term": m.group(0)})
                for pat in VAGUE_EVIDENCE:
                    for m in re.finditer(pat, low):
                        stats["vague_evidence"] += 1; hits["vague_evidence"].append({"kind": kind, "id": rid, "path": path, "term": m.group(0)})
                for m in PERCENT.finditer(s):
                    pct.append({"kind": kind, "id": rid, "path": path, "value": m.group(0)})
                if len(s) > 200:
                    shingle_index[(kind, rid, path)] = shingles(s)
            if kind == "lesson":
                lens.append((words, rid))
    lens.sort()
    # near-duplicate long passages across different records
    near = []
    keys = list(shingle_index)
    inv = collections.defaultdict(set)
    for k in keys:
        for sh in shingle_index[k]:
            inv[sh].add(k)
    pair_counts = collections.Counter()
    for sh, ks in inv.items():
        if 1 < len(ks) <= 30:
            for a, b in itertools.combinations(sorted(ks, key=str), 2):
                if a[1] != b[1]:
                    pair_counts[(a, b)] += 1
    for (a, b), n in pair_counts.items():
        j = n / max(1, min(len(shingle_index[a]), len(shingle_index[b])))
        if j >= 0.5:
            near.append({"a": f"{a[0]}:{a[1]}:{a[2]}", "b": f"{b[0]}:{b[1]}:{b[2]}", "overlap": round(j, 2)})
    R["text"] = {"absolute_term_hits": stats["absolute"], "vague_evidence_hits": stats["vague_evidence"],
                 "absolute_samples": hits["absolute"][:60], "vague_samples": hits["vague_evidence"][:60],
                 "percentages_found": len(pct), "percentage_samples": pct[:60],
                 "lesson_word_counts": {"min": lens[0] if lens else None, "median": lens[len(lens) // 2] if lens else None, "max": lens[-1] if lens else None, "n": len(lens)},
                 "near_duplicate_passages": sorted(near, key=lambda x: -x["overlap"])[:80], "near_duplicate_count": len(near)}

    # --- sources
    src = [r for _, r in records["source"]]
    urls = collections.Counter(r.get("verifiable_url") for r in src if r.get("verifiable_url"))
    R["sources"] = {"records": len(src),
                    "by_type": dict(collections.Counter(r.get("source_type") for r in src)),
                    "by_access": dict(collections.Counter(r.get("access_level") for r in src)),
                    "by_processing": dict(collections.Counter(r.get("processing_status") for r in src)),
                    "missing_url": sum(1 for r in src if not r.get("verifiable_url")),
                    "duplicate_urls": [u for u, n in urls.items() if n > 1],
                    "doi_like": sum(1 for r in src if re.search(r"10\.\d{4,9}/", str(r.get("verifiable_url")))),
                    "license_values": dict(collections.Counter(str(r.get("license_and_reuse"))[:60] for r in src).most_common(12))}

    # evidence classification distribution in claims and source refs
    cls = collections.Counter(r.get("classification") for _, r in records["evidence"])
    R["evidence_classification"] = dict(cls)

    summary = {
        "files": len(R["files"]), "json_ok": sum(1 for f in R["files"] if f.get("json")),
        "encoding_issues": len(R["encoding"]), "schema": {k: R["schema"].get(k) for k in ("status", "records_checked", "records_failed")},
        "schema_error_count": len(R["schema"].get("errors", [])),
        "ids": R["ids"], "exact_duplicates": len(R["duplicates"]), "conflicting_versions": len(R["conflicting_versions"]),
        "dangling_refs": len(R["dangling_refs"]), "cycles": len(R["cycles"]),
        "simulations_with_issues": sum(1 for s in R["simulation_graph"] if s["issues"]),
        "curriculum": {k: (len(v) if isinstance(v, list) else v) for k, v in R["curriculum"].items()},
        "absolute_term_hits": R["text"]["absolute_term_hits"], "vague_evidence_hits": R["text"]["vague_evidence_hits"],
        "percentages_found": R["text"]["percentages_found"], "near_duplicate_passages": R["text"]["near_duplicate_count"],
    }
    R["summary"] = summary
    if out:
        json.dump(R, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
