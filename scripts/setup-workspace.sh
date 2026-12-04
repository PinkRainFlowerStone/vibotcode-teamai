#!/bin/sh
set -eu

case $0 in
  */*) SCRIPT_PATH=$0 ;;
  *) SCRIPT_PATH=$(command -v "$0") ;;
esac
SCRIPT_DIR=$(CDPATH= cd -- "${SCRIPT_PATH%/*}" && pwd)

if ! command -v node >/dev/null 2>&1; then
  echo 'Node.js 20 or newer is required. Install Node.js, then retry.' >&2
  exit 1
fi

exec node "$SCRIPT_DIR/setup-workspace.mjs" "$@"
