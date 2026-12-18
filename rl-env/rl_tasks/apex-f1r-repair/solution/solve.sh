#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/app}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

cd "${APP_DIR}"
mkdir -p "${APP_DIR}/src" "${APP_DIR}/.runtime" "${APP_DIR}/dist"
find "${APP_DIR}/src" -mindepth 1 -delete
cp -R "${SCRIPT_DIR}/src/." "${APP_DIR}/src/"
npm --prefix "${APP_DIR}" run build
