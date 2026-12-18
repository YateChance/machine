#!/usr/bin/env bash
set -euo pipefail
export CUDA_VISIBLE_DEVICES="" TZ=UTC
unset VK_DRIVER_FILES VK_ICD_FILENAMES DISPLAY NODE_OPTIONS
here=$(cd -- "$(dirname -- "$0")" && pwd -P)
out=${VERIFIER_OUT_DIR:-/logs/verifier}
mkdir -p -- "$out"
rm -f -- "$out/reward.json" "$out/verifier_fault.json" "$out/metrics.json"
if timeout -k 2s 87s node "$here/verifier.mjs" "$@"; then
  if [[ -s "$out/reward.json" && -s "$out/metrics.json" && ! -e "$out/verifier_fault.json" ]]; then exit 0; fi
fi
rm -f -- "$out/reward.json"
if [[ ! -s "$out/verifier_fault.json" ]]; then
  temporary=$(mktemp "$out/.fault.XXXXXXXX")
  printf '%s\n' '{"status":"VERIFIER_FAULT","reward":null,"training_mask":0,"reason":"Verifier process exceeded its budget or terminated unexpectedly"}' > "$temporary"
  mv -f -- "$temporary" "$out/verifier_fault.json"
fi
exit 2
