set -eo pipefail
source templates/env.sh
if [[ ${CAD_GPU_LOCKED:-0} != 1 ]]; then
  exec env CAD_GPU_LOCKED=1 flock -w 1800 /tmp/autodl-gpu.lock bash "$0" "$@"
fi
case "$1" in
  pbr) shift; exec "$PBR_NODE" scripts/materials.mjs "$@" ;;
  verify) shift; exec node scripts/verify.mjs "$@" ;;
  *) exec "$@" ;;
esac
