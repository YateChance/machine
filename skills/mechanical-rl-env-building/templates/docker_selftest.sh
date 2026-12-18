#!/usr/bin/env bash
# Real linux/amd64 Docker Self-Test Runner (D Gate)
#
# Validates a Harbor mechanical CAD RL task end-to-end inside an isolated container:
#   1. Builds linux/amd64 image (--provenance=false --sbom=false)
#   2. Runs a no-network file:// Chromium SwiftShader WebGL2 probe on /app/dist/index.html
#   3. Grades BEFORE starter as root -> expects accepted=false
#   4. Runs solution/solve.sh as agent user -> grades AFTER as root -> expects accepted=true & Q >= 80
#   5. Optionally repeats AFTER grading JUDGE_RUNS times (default 1; set 3 when JUDGE_* configured)
#
# Usage:
#   bash docker_selftest.sh <task_dir> [out_log_file]
#   JUDGE_BASE_URL=... JUDGE_API_KEY=... JUDGE_MODEL=... JUDGE_RUNS=3 bash docker_selftest.sh <task_dir> <out_log_file>

set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: docker_selftest.sh <task_dir> [out_log_file]" >&2
  exit 1
fi

TASK_DIR="$(cd "$1" && pwd)"
OUT_LOG="${2:-}"
TASK_BASENAME="$(basename "${TASK_DIR}")"
IMAGE_TAG="mech-rl-selftest/${TASK_BASENAME}:latest"
JUDGE_RUNS="${JUDGE_RUNS:-1}"

if [[ -n "${OUT_LOG}" ]]; then
  mkdir -p "$(dirname "${OUT_LOG}")"
  exec > >(tee "${OUT_LOG}") 2>&1
fi

echo "=== Mechanical CAD RL Docker Self-Test ==="
echo "timestamp=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "task=${TASK_BASENAME}"
echo "host_arch=$(uname -m)"

if ! command -v docker >/dev/null 2>&1; then
  echo "ERROR: docker CLI not found on this host (D Gate requires a linux/amd64 Docker host)." >&2
  exit 3
fi

echo "[1/5] Building linux/amd64 image: ${IMAGE_TAG}"
docker buildx build \
  --platform linux/amd64 \
  --provenance=false \
  --sbom=false \
  --load \
  -t "${IMAGE_TAG}" \
  -f "${TASK_DIR}/environment/Dockerfile" \
  "${TASK_DIR}/environment"

IMAGE_ID="$(docker image inspect --format '{{.Id}}' "${IMAGE_TAG}")"
echo "image_id=${IMAGE_ID}"

TMP_DIR="$(mktemp -d)"
CID=""
cleanup() {
  if [[ -n "${CID}" ]]; then
    docker rm -f "${CID}" >/dev/null 2>&1 || true
  fi
  rm -rf "${TMP_DIR}"
}
trap cleanup EXIT

NET_FLAG="--network=none"
ENV_ARGS=()
VERIFIER_EXTRA=("--objective-only")
if [[ -n "${JUDGE_BASE_URL:-}" && -n "${JUDGE_API_KEY:-}" && -n "${JUDGE_MODEL:-}" ]]; then
  echo "judge_mode=enabled (JUDGE_RUNS=${JUDGE_RUNS}, network enabled for judge calls only)"
  NET_FLAG="--network=bridge"
  ENV_ARGS+=(-e "JUDGE_BASE_URL=${JUDGE_BASE_URL}" -e "JUDGE_API_KEY=${JUDGE_API_KEY}" -e "JUDGE_MODEL=${JUDGE_MODEL}")
  VERIFIER_EXTRA=("--require-judge")
else
  echo "judge_mode=objective-only (network disabled)"
fi

echo "[2/5] Starting isolated container, checking read-only boundary & probing file:// SwiftShader WebGL2"
CID="$(docker run -d \
  --platform linux/amd64 \
  ${NET_FLAG} \
  -v "${TASK_DIR}/tests:/tests:ro" \
  -v "${TASK_DIR}/solution:/solution:ro" \
  -v "${TMP_DIR}:/logs/verifier" \
  "${ENV_ARGS[@]}" \
  "${IMAGE_TAG}" \
  sleep 7200)"

docker exec -u agent "${CID}" bash -c '
set -e
for protected in /app/package.json /app/scripts/build.mjs /opt/deps/node_modules /opt/runtime/build.mjs; do
  if [ -w "$protected" ]; then
    echo "FAIL: agent unexpectedly has write access to $protected" >&2
    exit 1
  fi
done
echo "{\"readonly_boundary_ok\":true}"
'

docker exec -u agent "${CID}" node -e '
import("playwright").then(async ({ chromium }) => {
  const browser = await chromium.launch({
    headless: true,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox"],
  });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await page.goto("file:///app/dist/index.html", { waitUntil: "domcontentloaded" });
  const glOk = await page.evaluate(() => {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    return Boolean(gl && gl.getParameter(gl.RENDERER));
  });
  await browser.close();
  console.log(JSON.stringify({ webgl2_probe_ok: glOk }));
  if (!glOk) process.exit(1);
});
'

echo "[3/5] Grading BEFORE starter (expect accepted=false)"
docker exec -u root "${CID}" bash /tests/test.sh "${VERIFIER_EXTRA[@]}"
echo "--- BEFORE reward.json ---"
cat "${TMP_DIR}/reward.json"
BEFORE_ACCEPTED="$(node -e "const r=JSON.parse(require('fs').readFileSync('${TMP_DIR}/reward.json','utf8')); console.log(r.accepted);")"
if [[ "${BEFORE_ACCEPTED}" != "false" ]]; then
  echo "FAIL: BEFORE starter unexpectedly accepted!" >&2
  exit 1
fi

echo "[4/5] Applying Oracle solution/solve.sh as agent user"
docker exec -u agent "${CID}" bash /solution/solve.sh

echo "[5/5] Grading AFTER Oracle (${JUDGE_RUNS} run(s), expect accepted=true & Q >= 80)"
for i in $(seq 1 "${JUDGE_RUNS}"); do
  echo "--- AFTER run ${i}/${JUDGE_RUNS} ---"
  T0="$(date +%s)"
  docker exec -u root "${CID}" bash /tests/test.sh "${VERIFIER_EXTRA[@]}"
  T1="$(date +%s)"
  echo "elapsed_sec=$((T1 - T0))"
  cat "${TMP_DIR}/reward.json"
  AFTER_OK="$(node -e "const r=JSON.parse(require('fs').readFileSync('${TMP_DIR}/reward.json','utf8')); console.log(r.status==='VALID' && r.accepted===true && r.Q>=80);")"
  if [[ "${AFTER_OK}" != "true" ]]; then
    echo "FAIL: AFTER Oracle failed on run ${i}!" >&2
    exit 1
  fi
done

echo "--- AFTER metrics.json summary ---"
node -e "const m=JSON.parse(require('fs').readFileSync('${TMP_DIR}/metrics.json','utf8')); console.log(JSON.stringify({ name: m.name, status: m.status, summary: m.summary, channelReport: m.channelReport }, null, 2));"
echo "=== DOCKER SELF-TEST PASS (BEFORE=0, AFTER=1) ==="
