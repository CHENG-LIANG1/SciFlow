#!/bin/sh
set -eu

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$script_dir"

case "${SCIFLOW_LANG:-${LANG:-en}}" in
  zh*) language=zh ;;
  *) language=en ;;
esac

docker compose up -d --build --wait

url="http://127.0.0.1:${SCIFLOW_PORT:-8000}"
if [ "$language" = "zh" ]; then
  printf '\nSciFlow 已启动：%s\n' "$url"
else
  printf '\nSciFlow is running at %s\n' "$url"
fi

case "$(uname -s)" in
  Darwin) open "$url" ;;
  Linux) command -v xdg-open >/dev/null 2>&1 && xdg-open "$url" >/dev/null 2>&1 || true ;;
esac
