#!/usr/bin/env bash
# Starts a local MongoDB 7 server if one is not already listening on 27017.
set -euo pipefail

MONGO_VERSION="7.0.14"
ARCHIVE="mongodb-linux-x86_64-ubuntu2204-${MONGO_VERSION}.tgz"
CACHE_DIR="${HOME}/.cache/freecode-deps"
MONGO_DIR="${CACHE_DIR}/mongodb-linux-x86_64-ubuntu2204-${MONGO_VERSION}"
DATA_DIR="${HOME}/.cache/freecode-mongo/data"
LOG_FILE="${HOME}/.cache/freecode-mongo/mongod.log"

if (echo > /dev/tcp/127.0.0.1/27017) >/dev/null 2>&1; then
  echo "MongoDB already running on 27017"
  exit 0
fi

mkdir -p "${CACHE_DIR}" "${DATA_DIR}" "$(dirname "${LOG_FILE}")"

if [ ! -x "${MONGO_DIR}/bin/mongod" ]; then
  echo "Downloading MongoDB ${MONGO_VERSION}..."
  curl -sL "https://fastdl.mongodb.org/linux/${ARCHIVE}" -o "${CACHE_DIR}/mongo.tgz"
  tar -xzf "${CACHE_DIR}/mongo.tgz" -C "${CACHE_DIR}"
  rm -f "${CACHE_DIR}/mongo.tgz"
fi

"${MONGO_DIR}/bin/mongod" \
  --dbpath "${DATA_DIR}" \
  --logpath "${LOG_FILE}" \
  --bind_ip 127.0.0.1 \
  --port 27017 \
  --fork >/dev/null

echo "MongoDB started on mongodb://127.0.0.1:27017 (log: ${LOG_FILE})"
