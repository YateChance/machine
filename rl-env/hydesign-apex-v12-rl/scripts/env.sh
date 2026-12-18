#!/usr/bin/env bash
export PROJ="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
mkdir -p "$PROJ"/.runtime/{tmp,npm,cache,config,run,home,state,data}
if [[ -z ${PLAYWRIGHT_BROWSERS_PATH:-} && -d $HOME/.cache/ms-playwright ]]; then
  export PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"
fi
export HOME="$PROJ/.runtime/home" TMPDIR="$PROJ/.runtime/tmp" npm_config_cache="$PROJ/.runtime/npm"
export TMP="$TMPDIR" TEMP="$TMPDIR" XDG_CACHE_HOME="$PROJ/.runtime/cache" XDG_CONFIG_HOME="$PROJ/.runtime/config"
export XDG_RUNTIME_DIR="$PROJ/.runtime/run" XDG_STATE_HOME="$PROJ/.runtime/state" XDG_DATA_HOME="$PROJ/.runtime/data"
export CUDA_VISIBLE_DEVICES="" TZ=UTC
unset VK_DRIVER_FILES VK_ICD_FILENAMES DISPLAY __GLX_VENDOR_LIBRARY_NAME
export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
export npm_config_offline=true npm_config_update_notifier=false npm_config_audit=false npm_config_fund=false
export NODE_PATH="$PROJ/node_modules${NODE_PATH:+:$NODE_PATH}"
