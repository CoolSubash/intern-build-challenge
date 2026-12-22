#!/usr/bin/env bash
# Builds the PDF versions of the docs (with all diagrams) into docs/pdf/.
# Needs Node 18+ and Chrome or Chromium (set CHROME_PATH if it is not found automatically).
set -euo pipefail
cd "$(dirname "$0")/../tools/pdf"
[ -d node_modules ] || npm ci --no-audit --no-fund
node build-pdf.mjs
