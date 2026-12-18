#!/usr/bin/env bash
# Production-style preview: one Express process serves the API and the built React app.
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/ensure-mongo.sh
# A restored/slept workspace loses node_modules and build output (both are not saved).
if [ ! -d server/node_modules ] || [ ! -d client/node_modules ]; then
  echo "Installing dependencies from lockfiles..."
  npm ci --prefix server --no-audit --no-fund
  npm ci --prefix client --no-audit --no-fund
fi
if [ ! -f client/dist/index.html ]; then
  echo "Building client..."
  npm run build
fi
# Sleep wipes the local database; restore the demo login if it is missing.
# `--if-missing` is a single existence check and never overwrites existing data.
node server/src/seed.js --if-missing || echo "[seed] could not verify demo workspace; continuing"
export NODE_ENV="${NODE_ENV:-production}"
export PORT="${PORT:-3000}"
export COOKIE_SECURE="${COOKIE_SECURE:-false}"
export COOKIE_SAME_SITE="${COOKIE_SAME_SITE:-lax}"
exec node server/src/server.js
