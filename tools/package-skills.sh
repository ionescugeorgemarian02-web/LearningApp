#!/usr/bin/env bash
# Package the project skills in .claude/skills/ as uploadable .skill archives.
# Usage: tools/package-skills.sh <output_dir> [skill-creator-dir]
# The knowledgebase-validator skill gets copies of the canonical validators from tools/
# so the archive is self-contained; the repo copy keeps pointing at tools/ (single source of truth).
set -euo pipefail
OUT="${1:?output dir required}"
SC="${2:-${SKILL_CREATOR_DIR:-}}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$OUT"
cp -r "$ROOT/.claude/skills/." "$STAGE/"
mkdir -p "$STAGE/knowledgebase-validator/scripts"
cp "$ROOT/tools/content/contract.mjs" "$ROOT/tools/content/validate.mjs" "$ROOT/tools/legacy_kb_audit.py" "$STAGE/knowledgebase-validator/scripts/"
for dir in "$STAGE"/*/; do
  name="$(basename "$dir")"
  if [ -n "$SC" ] && [ -d "$SC/scripts" ]; then
    (cd "$SC" && python3 -m scripts.package_skill "$dir" "$OUT" >/dev/null) && echo "packaged $name"
  else
    (cd "$STAGE" && zip -qr "$OUT/$name.skill" "$name") && echo "zipped $name (skill-creator not found; plain zip)"
  fi
done
