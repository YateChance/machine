#!/usr/bin/env bash
set -uo pipefail
PROJ=/root/autodl-tmp/chronodex-rubik-cad-codex
source "$PROJ/scripts/env.sh"
cd "$PROJ"
LOG="$PROJ/.runtime/logs/codex-run.jsonl"
EXIT_FILE="$PROJ/.runtime/logs/EXIT"
STATUS_FILE="$PROJ/.runtime/logs/STATUS.json"
rm -f "$EXIT_FILE"
: > "$LOG"

printf '{"state":"running","started":"%s","project":"%s"}\n' "$(date -u +%FT%TZ)" "$PROJ" > "$STATUS_FILE"

{
  echo "# 预加载专业技能规范（必须严格遵守！）"
  echo "## Skill 1: threejs-cad-assembly/SKILL.md"
  cat /root/autodl-tmp/GameDev/WebGame/Skills/Subskills/threejs-cad-assembly/SKILL.md
  echo ""
  echo "## Skill 1 Reference: kinematics-and-mates.md (含第6节：严禁越轴转动铁律)"
  cat /root/autodl-tmp/GameDev/WebGame/Skills/Subskills/threejs-cad-assembly/references/kinematics-and-mates.md
  echo ""
  echo "## Skill 2: procedural-pbr/SKILL.md"
  cat /root/autodl-tmp/GameDev/WebGame/Skills/Subskills/procedural-pbr/SKILL.md
  echo ""
  echo "# 当前任务工单：CHRONO-DEX V5"
  cat "$PROJ/docs/TASK_ORDER.md"
} > "$PROJ/.runtime/prompt.md"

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

timeout --kill-after=30s 120m \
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
    -i "$PROJ/refs/chronodex_rubik_hero_ref.jpg" \
    -i "$PROJ/refs/chronodex_rubik_macro_ref.jpg" \
    - < "$PROJ/.runtime/prompt.md" > "$LOG" 2>&1
CODEX_RC=$?

VERIFY_RC=0
if [ -f "$PROJ/scripts/build.mjs" ]; then
  npm test >> "$PROJ/.runtime/logs/post-verify.log" 2>&1 || VERIFY_RC=$?
  npm run build >> "$PROJ/.runtime/logs/post-verify.log" 2>&1 || VERIFY_RC=$?
  if [ -f "$PROJ/scripts/verify-gpu.mjs" ]; then
    npm run verify:gpu >> "$PROJ/.runtime/logs/post-verify.log" 2>&1 || VERIFY_RC=$?
  fi
fi

git add -A >> "$PROJ/.runtime/logs/post-verify.log" 2>&1 || true
git commit -m "feat: CHRONO-DEX V5 ceramic-white & gunmetal-titanium 1-DOF Rubik dexterous hand + procedural-pbr v2.1.0" >> "$PROJ/.runtime/logs/post-verify.log" 2>&1 || true

FINAL_STATE="done"
[ "$VERIFY_RC" -ne 0 ] && FINAL_STATE="verify_warn"
[ ! -f "$PROJ/dist/index.html" ] && FINAL_STATE="failed"

printf '{"state":"%s","codex_rc":%d,"verify_rc":%d,"finished":"%s"}\n' "$FINAL_STATE" "$CODEX_RC" "$VERIFY_RC" "$(date -u +%FT%TZ)" > "$STATUS_FILE"
echo "$CODEX_RC" > "$EXIT_FILE"
exit "$CODEX_RC"
