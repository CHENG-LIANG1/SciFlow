#!/bin/sh
set -eu

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
SCIFLOW_LANG=en exec "$script_dir/start-local.sh"
