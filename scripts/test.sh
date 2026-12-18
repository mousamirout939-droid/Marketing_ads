#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/ensure-mongo.sh
export NODE_ENV=test
export MONGODB_URI="${MONGODB_URI_TEST:-mongodb://127.0.0.1:27017/orbit_marketing_test}"
export MONGODB_URI_PLATFORM="${MONGODB_URI_PLATFORM:-mongodb://127.0.0.1:27017/orbit_marketing_platform_test}"
export JWT_SECRET="${JWT_SECRET:-test-secret-only}"
export SEED_ON_REGISTER=false
cd server
npm test
