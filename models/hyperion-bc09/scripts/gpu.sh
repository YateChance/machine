#!/usr/bin/env bash
set -e
source templates/env.sh
if [[ ${CAD_GPU_LOCKED:-0} == 1 ]]; then
  exec "$@"
fi
exec env CAD_GPU_LOCKED=1 flock -w 1800 /tmp/autodl-gpu.lock "$@"
