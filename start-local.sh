#!/bin/sh
set -eu

docker compose up -d --build --wait

url="http://127.0.0.1:${SCIFLOW_PORT:-8000}"
printf '\nSciFlow 已启动：%s\n' "$url"

case "$(uname -s)" in
  Darwin) open "$url" ;;
  Linux) command -v xdg-open >/dev/null 2>&1 && xdg-open "$url" >/dev/null 2>&1 || true ;;
esac
