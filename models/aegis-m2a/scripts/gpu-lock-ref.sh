#!/usr/bin/env bash
set -e
source templates/env.sh
owner=$(lslocks -nro PID,MODE,PATH | awk '$2=="WRITE"&&$3=="/tmp/autodl-gpu.lock"{print $1;exit}')
parent=$PPID
case "$1" in
  pbr) command=("$PBR_NODE" scripts/materials.mjs) ;;
  bake) command=("$PBR_NODE" "$2" "$3") ;;
  phase1) command=(node scripts/verify-phase1-gpu.mjs) ;;
  final) command=(node scripts/verify-gpu.mjs) ;;
  *) exit 2 ;;
esac
while [[ $owner && $parent -gt 1 ]]; do
  if [[ $parent == "$owner" ]]; then exec "${command[@]}"; fi
  parent=$(ps -p "$parent" -o ppid= | tr -d ' ')
done
exec flock -w 1800 /tmp/autodl-gpu.lock "${command[@]}"
