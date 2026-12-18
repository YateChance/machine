PROJ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
export PROJ
export PATH="/root/autodl-tmp/.tools/node-v22.23.5-linux-x64/bin:$PATH"
export NODE_PATH="$PROJ/node_modules"
export HOME="$PROJ/.runtime/home" TMPDIR="$PROJ/.runtime/tmp"
export TMP="$TMPDIR" TEMP="$TMPDIR" XDG_CACHE_HOME="$PROJ/.runtime/cache" XDG_CONFIG_HOME="$PROJ/.runtime/config" XDG_RUNTIME_DIR="$PROJ/.runtime/run" XDG_STATE_HOME="$PROJ/.runtime/state" XDG_DATA_HOME="$PROJ/.runtime/data"
export npm_config_cache="$PROJ/.runtime/npm" npm_config_userconfig="$HOME/.npmrc" npm_config_update_notifier=false npm_config_audit=false npm_config_fund=false
export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 PLAYWRIGHT_BROWSERS_PATH="/root/autodl-tmp/helix-17-codex/.runtime/browser"
export __GL_SHADER_DISK_CACHE_PATH="$XDG_CACHE_HOME" CUDA_CACHE_PATH="$XDG_CACHE_HOME/cuda" MESA_SHADER_CACHE_DIR="$XDG_CACHE_HOME/mesa"
export GIT_TERMINAL_PROMPT=0 TZ=UTC
if [[ -f /etc/vulkan/icd.d/nvidia_icd.json ]]; then
  driver="$PROJ/.runtime/egl.json"
  if [[ ! -s "$driver" ]]; then
    sed -e "s/libGLX_nvidia/libEGL_nvidia/" /etc/vulkan/icd.d/nvidia_icd.json > "$driver"
  fi
  export VK_DRIVER_FILES="$driver" VK_ICD_FILENAMES="$driver"
fi
export PBR_ROOT="/root/autodl-tmp/GameDev/WebGame/Skills/Subskills/procedural-pbr-v2.1.0"
export PBR_BROWSER="/root/autodl-tmp/GameDev/WebGame/Skills/Subskills/procedural-pbr-v2.1.0/.runtime/chrome-gpu-wrapper.sh"
