#!/usr/bin/env bash
# Fails if the production build did not emit MapLibre's web worker (it 404s on Pages otherwise).
set -euo pipefail
shopt -s nullglob
files=(dist/assets/maplibre-gl-worker*.js dist/assets/maplibre-gl-worker*.mjs)
if [ ${#files[@]} -eq 0 ]; then
  echo "ERROR: no maplibre-gl-worker in dist/assets - basemap would fail with 'Worker failed to load'." >&2
  ls dist/assets >&2 || true
  exit 1
fi
echo "OK: found ${files[*]}"
