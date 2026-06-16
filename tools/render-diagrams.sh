#!/usr/bin/env bash
#
# Render every Mermaid diagram under docs/diagrams/ to a high-resolution PNG in
# diagrams-png/ (gitignored). High scale prevents the pixelation you get on large
# graphs at the default scale. PNGs are review artifacts for your eyes — never the
# source of truth, never committed, never a build gate.
#
# Usage:   bash tools/render-diagrams.sh
# Tune:    MMDC_SCALE=4 MMDC_WIDTH=2600 bash tools/render-diagrams.sh   (bigger/crisper)
#
# Requires mermaid-cli:  npm install -g @mermaid-js/mermaid-cli
#
# A markdown file with N mermaid blocks produces <name>-1.png .. <name>-N.png.
# After rendering, OPEN each PNG and read it — confirm the flow is logical, every
# branch lands somewhere, nothing is cut off, labels are legible.

set -euo pipefail

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
SRC="$ROOT/docs/diagrams"
OUT="$ROOT/diagrams-png"
SCALE="${MMDC_SCALE:-3}"      # 3x by default — crisp for large diagrams
WIDTH="${MMDC_WIDTH:-2000}"   # generous canvas width in px
BG="${MMDC_BG:-white}"

if ! command -v mmdc >/dev/null 2>&1; then
  echo "mmdc not found. Install with: npm install -g @mermaid-js/mermaid-cli" >&2
  exit 1
fi

if [ ! -d "$SRC" ]; then
  echo "No docs/diagrams/ directory found at $SRC — nothing to render." >&2
  exit 0
fi

mkdir -p "$OUT"
count=0
fail=0

# Render each markdown file that actually contains a mermaid fence.
while IFS= read -r f; do
  grep -q '```mermaid' "$f" || continue
  rel="${f#"$SRC"/}"
  dest="$OUT/${rel%.md}"
  mkdir -p "$(dirname "$dest")"
  if mmdc -i "$f" -o "$dest.png" -s "$SCALE" -w "$WIDTH" -b "$BG" --quiet; then
    count=$((count + 1))
  else
    echo "FAILED: $f" >&2
    fail=$((fail + 1))
  fi
done < <(find "$SRC" -name '*.md')

echo "Rendered $count file(s) to $OUT (gitignored), scale=$SCALE width=$WIDTH."
[ "$fail" -gt 0 ] && echo "$fail file(s) failed to render — fix the Mermaid before continuing." >&2
echo "Now OPEN the PNGs and eyeball each one: a diagram that parses can still be wrong."
exit 0
