#!/usr/bin/env bash
PROJ=/root/autodl-tmp/dactyl-rubik-cad-codex
tmux has-session -t dactyl-rubik 2>/dev/null && echo "TMUX=ALIVE" || echo "TMUX=EXITED"
[ -f "$PROJ/.runtime/logs/STATUS.json" ] && cat "$PROJ/.runtime/logs/STATUS.json"
ls -lh "$PROJ/dist/index.html" "$PROJ/captures/" 2>/dev/null || true
