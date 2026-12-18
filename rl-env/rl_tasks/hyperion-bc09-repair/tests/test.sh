#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/app}"
VERIFIER_OUT_DIR="${VERIFIER_OUT_DIR:-/logs/verifier}"
TESTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export CUDA_VISIBLE_DEVICES=""
unset VK_DRIVER_FILES VK_ICD_FILENAMES || true

mkdir -p "${VERIFIER_OUT_DIR}"
if [[ "$(id -u)" == "0" ]]; then
  chmod 0700 "${VERIFIER_OUT_DIR}" || true
fi

EXTRA_FLAGS=()
if [[ -f /opt/runtime/build.mjs || "${VERIFY_SOURCE_PARITY:-0}" == "1" ]]; then
  EXTRA_FLAGS+=(--verify-source-parity)
fi
if [[ -f "${TESTS_DIR}/verifier/kinematics_hook.mjs" ]]; then
  EXTRA_FLAGS+=(--kinematics-hook "${TESTS_DIR}/verifier/kinematics_hook.mjs")
fi

exec node "${TESTS_DIR}/verifier/run_verifier.mjs" \
  --project "${APP_DIR}" \
  --profile "spacecraft-starship" \
  --profiles-dir "${TESTS_DIR}/verifier/profiles" \
  --out-dir "${VERIFIER_OUT_DIR}" \
  --backend swiftshader \
  --rl \
  "${EXTRA_FLAGS[@]}" \
  "$@"
