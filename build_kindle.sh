#!/usr/bin/env bash
set -euo pipefail

# Entre Voces — One-command setup, 4K upscale, and verification script for M2 Mac
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FORMAT="${1:-both}"          # cbz | pdf | both
QUALITY="${2:-88}"           # JPEG quality (1-95)
VENV_DIR="$SCRIPT_DIR/.venv-kindle"
OUT_DIR="$SCRIPT_DIR/kindle_ready"

echo "==> Working directory: $SCRIPT_DIR"

# 1. Verify required project files
if [[ ! -f "$SCRIPT_DIR/docs/data/series.json" ]]; then
  echo "ERROR: Missing $SCRIPT_DIR/docs/data/series.json" >&2
  exit 1
fi
if [[ ! -f "$SCRIPT_DIR/build_kindle_books.py" ]]; then
  echo "ERROR: Missing $SCRIPT_DIR/build_kindle_books.py" >&2
  exit 1
fi

# 2. Check Python 3
if ! command -v python3 >/dev/null 2>&1; then
  echo "ERROR: python3 is required. Install with: brew install python" >&2
  exit 1
fi

# 3. Create isolated venv (avoids macOS PEP 668 externally-managed-environment error)
if [[ ! -d "$VENV_DIR" ]]; then
  echo "==> Creating Python virtual environment at $VENV_DIR"
  python3 -m venv "$VENV_DIR"
fi
# shellcheck disable=SC1091
source "$VENV_DIR/bin/activate"

echo "==> Installing/verifying Python dependencies (pillow, img2pdf)..."
python -m pip install --quiet --upgrade pip
python -m pip install --quiet pillow img2pdf

# 4. Run the 4K builder (auto-uses realesrgan-ncnn-vulkan if installed, else 8-core Lanczos)
echo "==> Building 4K volumes (format=$FORMAT, quality=$QUALITY)..."
python "$SCRIPT_DIR/build_kindle_books.py" \
  --voces-dir "$SCRIPT_DIR" \
  --out-dir "$OUT_DIR" \
  --format "$FORMAT" \
  --quality "$QUALITY"

# 5. Verify all 3 volumes were created and check KDP 650 MB limit
echo ""
echo "==> Verifying output files in $OUT_DIR:"
MAX_BYTES=$((650 * 1024 * 1024))
MISSING=0

verify_file() {
  local f="$1"
  if [[ ! -s "$f" ]]; then
    echo "  [MISSING/EMPTY] $f" >&2
    MISSING=1
    return
  fi
  local bytes
  bytes=$(stat -f%z "$f")
  local mb
  mb=$(awk "BEGIN {printf \"%.1f\", $bytes / (1024*1024)}")
  if (( bytes > MAX_BYTES )); then
    echo "  [WARN >650MB] $(basename "$f") — ${mb} MB (re-run with lower quality, e.g.: ./build_kindle.sh $FORMAT 82)"
  else
    echo "  [OK] $(basename "$f") — ${mb} MB"
  fi
}

for vol in libro-01 libro-02 libro-03; do
  if [[ "$FORMAT" == "cbz" || "$FORMAT" == "both" ]]; then
    verify_file "$OUT_DIR/entre-voces-$vol.cbz"
  fi
  if [[ "$FORMAT" == "pdf" || "$FORMAT" == "both" ]]; then
    verify_file "$OUT_DIR/entre-voces-$vol.pdf"
  fi
done

if (( MISSING != 0 )); then
  echo "ERROR: One or more output files failed verification." >&2
  exit 1
fi

echo ""
echo "All volumes verified! Next step: open Amazon Kindle Create -> New Project -> Comics -> import each file from $OUT_DIR -> Export .kpf."