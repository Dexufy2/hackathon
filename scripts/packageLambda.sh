#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Install the API workspace dependency tree into a fresh staging area, including nested dependencies.
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
for manifest in package.json package-lock.json apps/api/package.json apps/web/package.json packages/core/package.json; do
  mkdir -p "$stage/$(dirname "$manifest")"
  cp "$manifest" "$stage/$manifest"
done
npm ci --prefix "$stage" --workspace @civic/api --omit=dev --ignore-scripts --no-audit
cp -R apps/api/dist apps/api/data "$stage/apps/api/"
mkdir -p "$stage/apps/api/fixtures"
cp -R apps/api/fixtures/skas-2026 "$stage/apps/api/fixtures/"
# Lambda zip extraction must work without npm workspace symlinks.
rm "$stage/node_modules/@civic/core"
mkdir -p "$stage/node_modules/@civic/core"
cp -R packages/core/dist packages/core/package.json "$stage/node_modules/@civic/core/"
rm -f "$stage/node_modules/@civic/api"
find "$stage" -type d -name .bin -prune -exec rm -rf {} +
mkdir -p infra/runtime
rm -rf infra/runtime/apps infra/runtime/node_modules
mv "$stage/apps" "$stage/node_modules" infra/runtime/
rm -rf infra/runtime/apps/web
cp infra/Makefile infra/runtime/
