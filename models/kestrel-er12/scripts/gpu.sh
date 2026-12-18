#!/usr/bin/env bash
set -eo pipefail
source ./templates/env.sh
if [[ ${CAD_GPU_LOCKED:-0} != 1 ]]; then
  exec env CAD_GPU_LOCKED=1 flock -w 1800 /tmp/autodl-gpu.lock bash scripts/gpu.sh "$@"
fi
if [[ ${1:-} == pbr ]]; then
  shift
  exec "$PBR_NODE" scripts/pbr.mjs "$@"
elif [[ ${1:-} == preview ]]; then
  exec node scripts/preview.mjs
fi
exec node scripts/verify.mjs
