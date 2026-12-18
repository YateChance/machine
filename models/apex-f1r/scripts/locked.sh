set -eu
source ./templates/env.sh
if [[ ${CAD_GPU_LOCKED:-0} != 1 ]]; then
  exec env CAD_GPU_LOCKED=1 flock -w 1800 /tmp/autodl-gpu.lock bash "$0" "$@"
fi
case "$1" in
  pbr)
    "$PBR_NODE" "$PBR_ROOT/selfcheck.mjs"
    exec "$PBR_NODE" scripts/pbr.mjs ;;
  verify) exec node scripts/verify.mjs ;;
  film) exec node scripts/film.mjs ;;
  preview) shift; exec node scripts/preview.mjs "$@" ;;
  *) exit 2 ;;
esac
