#!/bin/sh
set -eu

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$script_dir"

case "${SCIFLOW_LANG:-${LANG:-en}}" in
  zh*) language=zh ;;
  *) language=en ;;
esac

docker compose down
if [ "$language" = "zh" ]; then
  printf '\nSciFlow 已停止，文档和数据库数据仍保留在本机 Docker 卷中。\n'
else
  printf '\nSciFlow stopped. Documents and database data remain in local Docker volumes.\n'
fi
