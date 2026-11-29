#!/usr/bin/env bash
set -euo pipefail

mkdir -p dist
cp -R web/. dist/
cp assets/branding/app_icon.png dist/app-icon.png

VERSION="0.1.0-preview"
COMMIT="$(git rev-parse --short HEAD 2>/dev/null || printf 'local')"
DEPLOYED_AT="$(date -u +'%Y-%m-%dT%H:%M:%SZ')"

printf '{"version":"%s","commit":"%s","deployedAt":"%s"}\n' \
  "$VERSION" "$COMMIT" "$DEPLOYED_AT" > dist/version.json

echo "Built Pottery Manager $VERSION ($COMMIT) at $DEPLOYED_AT"
