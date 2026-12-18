#!/usr/bin/env bash
set -euo pipefail
here=$(cd -- "$(dirname -- "$0")" && pwd -P)
cd -- "${APP_DIR:-/app}"
cp -R "$here/src/." src/
export npm_config_offline=true npm_config_update_notifier=false
npm run build
