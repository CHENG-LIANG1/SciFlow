#!/bin/sh
set -eu

docker compose down
printf '\nSciFlow 已停止，文档和数据库数据仍保留在本机 Docker 卷中。\n'
