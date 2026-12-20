#!/usr/bin/env sh
set -eu

INSTALL_DIR="${TOKENGUARD_HOME:-$HOME/.tokenguard}"
echo "Installing TokenGuard into $INSTALL_DIR ..."

if [ -d "$INSTALL_DIR/.git" ]; then
  git -C "$INSTALL_DIR" pull --ff-only --quiet
else
  rm -rf "$INSTALL_DIR"
  git clone --depth 1 --quiet https://github.com/cltstl543/tokenguard.git "$INSTALL_DIR"
fi

node "$INSTALL_DIR/bin/tokenguard.js" install --target all

echo ""
echo "TokenGuard installed! Scan your current repo:"
echo "  node \"$INSTALL_DIR/bin/tokenguard.js\" scan ."
