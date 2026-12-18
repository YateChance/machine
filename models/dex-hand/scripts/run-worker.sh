#!/usr/bin/env bash
set -uo pipefail
PROJ=/root/autodl-tmp/dex-hand-cad-codex
source "$PROJ/scripts/env.sh"
cd "$PROJ"
LOG="$PROJ/.runtime/logs/codex-run.jsonl"
EXIT_FILE="$PROJ/.runtime/logs/EXIT"
rm -f "$EXIT_FILE"
: > "$LOG"

RELAY_LINE="$(node - "/root/autodl-tmp/claude code中转.txt" << 'NEOF'
const fs = require("fs");
const txt = fs.readFileSync(process.argv[2], "utf8");
const m = txt.match(/^url:\s*(https?:\/\/[^\s]*8082[^\s]*)\s*\nkey:\s*(\S+)/m);
if (!m) process.exit(2);
process.stdout.write(m[1].replace(/\/$/, "") + "/v1\t" + m[2]);
NEOF
)"
RELAY_8082_URL="${RELAY_LINE%%$'\t'*}"
export RELAY_8082_KEY="${RELAY_LINE#*$'\t'}"
export CI=1 DEBIAN_FRONTEND=noninteractive IS_SANDBOX=1

timeout --kill-after=30s 90m \
  codex exec \
    --skip-git-repo-check --ephemeral --dangerously-bypass-approvals-and-sandbox --json \
    -C "$PROJ" \
    -c 'model_provider="relay8082"' \
    -c 'model_providers.relay8082.name="relay8082"' \
    -c "model_providers.relay8082.base_url=\"$RELAY_8082_URL\"" \
    -c 'model_providers.relay8082.env_key="RELAY_8082_KEY"' \
    -c 'model_providers.relay8082.wire_api="responses"' \
    -c 'model="gpt-6.3-astra"' \
    -c 'model_reasoning_effort="persistent"' \
    -c 'service_tier="default"' \
    - < "$PROJ/.runtime/prompt.md" > "$LOG" 2>&1
RC=$?
echo "$RC" > "$EXIT_FILE"
exit "$RC"
