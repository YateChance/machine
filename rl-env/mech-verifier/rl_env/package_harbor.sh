#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 2 ]]; then
  echo "Usage: package_harbor.sh <task_dir> <out_tar_gz>" >&2
  exit 1
fi

TASK_DIR="$(cd "$1" && pwd)"
OUT_TAR="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

node "${SCRIPT_DIR}/check_task_hygiene.mjs" "${TASK_DIR}"

mkdir -p "$(dirname "${OUT_TAR}")"
tar -C "$(dirname "${TASK_DIR}")" -czf "${OUT_TAR}" "$(basename "${TASK_DIR}")"

SHA="$(shasum -a 256 "${OUT_TAR}" 2>/dev/null | awk '{print $1}' || sha256sum "${OUT_TAR}" | awk '{print $1}')"
BYTES="$(wc -c < "${OUT_TAR}" | tr -d ' ')"
echo "{\"archive\":\"${OUT_TAR}\",\"bytes\":${BYTES},\"sha256\":\"${SHA}\"}"
