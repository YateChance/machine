#!/usr/bin/env bash
set -e
source templates/env.sh
owner=$(lslocks -nro PID,MODE,PATH | awk '$2=="WRITE"&&$3=="/tmp/autodl-gpu.lock"{print $1;exit}')
parent=$PPID
case ${1:-} in
  pbr) command=("$PBR_NODE" scripts/materials.mjs) ;;
  phase1) command=(node scripts/verify-phase1-gpu.mjs) ;;
  final) command=(node scripts/verify-gpu.mjs) ;;
  *) echo 'Usage: gpu-lock.sh pbr|phase1|final' >&2; exit 2 ;;
esac
while [[ $owner && $parent -gt 1 ]]; do
  if [[ $parent == "$owner" ]]; then exec "${command[@]}"; fi
  parent=$(ps -p "$parent" -o ppid= | tr -d ' ')
done
exec flock -w 1800 /tmp/autodl-gpu.lock "${command[@]}"
