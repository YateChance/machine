#!/usr/bin/env bash
export PROJ="$(cd "${PROJ:-$PWD}" && pwd -P)"
workspace=${CAD_WORKSPACE:-/root/autodl-tmp}
runtime="$PROJ/.runtime"
if [[ -z $PROJ || ( -f $PROJ/SKILL.md && -f $PROJ/templates/spatial-audit.mjs ) || -L $runtime ]]; then
  echo 'Source env.sh from a consuming project, not the skill directory.' >&2
  return 2 2>/dev/null || exit 2
fi
original_home=$HOME
export HOME="$runtime/home" TMPDIR="$runtime/tmp" TMP="$runtime/tmp" TEMP="$runtime/tmp"
export XDG_CACHE_HOME="$runtime/cache" XDG_CONFIG_HOME="$runtime/config" XDG_RUNTIME_DIR="$runtime/run"
export XDG_STATE_HOME="$runtime/state" XDG_DATA_HOME="$runtime/data" npm_config_cache="$runtime/npm"
export npm_config_update_notifier=false npm_config_audit=false npm_config_fund=false PYTHONDONTWRITEBYTECODE=1
export __GL_SHADER_DISK_CACHE_PATH="$XDG_CACHE_HOME" CUDA_CACHE_PATH="$XDG_CACHE_HOME/cuda" MESA_SHADER_CACHE_DIR="$XDG_CACHE_HOME/mesa"
export GIT_TERMINAL_PROMPT=0 TZ=UTC PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
mkdir -p "$runtime"/{home,tmp,cache,config,run,state,data,npm,logs}
chmod 700 "$XDG_RUNTIME_DIR"

for candidate in "${NODE_BIN:-}" "$(command -v node || :)" "$workspace"/.tools/node-v*/bin/node; do
  if [[ -x $candidate ]] && "$candidate" -e 'process.exit(+process.versions.node.split(".")[0] >= 22 ? 0 : 1)'; then
    export NODE_BIN="$candidate" PATH="$(dirname "$candidate"):$PATH"
    break
  fi
done
if [[ ! -x ${NODE_BIN:-} ]]; then echo 'Node 22+ required' >&2; return 2 2>/dev/null || exit 2; fi
for candidate in "${PBR_ROOT:-}" "$(dirname "${BASH_SOURCE[0]}")/../../procedural-pbr" "$workspace/GameDev/WebGame/Skills/Custom/procedural-pbr"; do
  if [[ -f $candidate/src/cli.ts ]]; then export PBR_ROOT="$(cd "$candidate" && pwd -P)"; break; fi
done
if [[ -x ${PBR_ROOT:-}/.runtime/chrome-gpu-wrapper.sh ]]; then export PBR_BROWSER="${PBR_BROWSER:-$PBR_ROOT/.runtime/chrome-gpu-wrapper.sh}"; fi
for candidate in "${PBR_NODE:-}" "$NODE_BIN" "$workspace"/.tools/node-v24*/bin/node "$original_home"/.vscode-server/cli/servers/*/server/node /root/.vscode-server/cli/servers/*/server/node; do
  if [[ -x $candidate && $("$candidate" -v 2>/dev/null) == v24.* ]]; then export PBR_NODE="$candidate"; break; fi
done
for candidate in "${PLAYWRIGHT_BROWSERS_PATH:-}" "$runtime/browser" "$original_home/.cache/ms-playwright" "$workspace"/*/.runtime/browser; do
  if [[ -d $candidate ]] && compgen -G "$candidate/chromium-*" >/dev/null; then export PLAYWRIGHT_BROWSERS_PATH="$candidate"; break; fi
done
if [[ -z ${VK_DRIVER_FILES:-} ]]; then
  for candidate in /etc/vulkan/icd.d/nvidia_icd.json /usr/share/vulkan/icd.d/{nvidia,intel,radeon}*.json; do
    [[ -r $candidate ]] || continue
    if [[ $candidate == *nvidia* ]] && grep -q libGLX_nvidia "$candidate"; then
      sed 's/libGLX_nvidia/libEGL_nvidia/' "$candidate" > "$runtime/egl.json"
      candidate="$runtime/egl.json"
    fi
    export VK_DRIVER_FILES="$candidate"
    break
  done
fi
if [[ -n ${VK_DRIVER_FILES:-} ]]; then export VK_ICD_FILENAMES="$VK_DRIVER_FILES"; fi
for candidate in "${PYTHON_FONTTOOLS:-}" /root/miniconda3/bin/python3 "$(command -v python3 || :)"; do
  if [[ -x $candidate ]] && "$candidate" -B -c 'import fontTools.subset, brotli' 2>/dev/null; then export PYTHON_FONTTOOLS="$candidate"; break; fi
done
for candidate in "${CJK_FONT_TTF:-}" "$PROJ"/refs/*SC*.ttf /usr/share/fonts/truetype/*/*SC*.ttf "$workspace"/*/.runtime/data/fonts/NotoSansSC*.ttf "$workspace"/*/.runtime/fonts/*SC*.ttf "$workspace"/*/.runtime/noto.ttf; do
  if [[ -s $candidate ]]; then export CJK_FONT_TTF="$candidate"; break; fi
done
unset candidate workspace runtime original_home
