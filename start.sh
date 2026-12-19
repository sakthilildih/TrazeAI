#!/bin/bash
# TRAZEAI for Mac and Linux: bash start.sh
# It sets up everything inside this folder and opens the website.
set -eu
cd "$(dirname "$0")"
export UV="$PWD/.tools/uv"
if [ ! -x "$UV" ]; then
  echo "Getting the installer (uv) into this folder..."
  curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$PWD/.tools" UV_NO_MODIFY_PATH=1 sh
fi
if [ ! -x .venv/bin/python ]; then
  echo "Making a Python 3.12 environment in .venv..."
  "$UV" venv --clear --python 3.12 .venv
fi
exec .venv/bin/python scripts/start.py "$@"
