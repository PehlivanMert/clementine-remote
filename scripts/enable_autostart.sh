#!/usr/bin/env bash
set -euo pipefail

SYSTEMD_USER_DIR="$HOME/.config/systemd/user"
OLD_SERVICE="clementine-watcher.service"
SERVICE_NAME="feishin-web-remote.service"
PROJECT_DIR="/home/mert/clementine-web-remote"

mkdir -p "$SYSTEMD_USER_DIR"

# Disable legacy Clementine watcher (which auto-opened desktop browser)
if systemctl --user list-unit-files "$OLD_SERVICE" >/dev/null 2>&1; then
  systemctl --user disable --now "$OLD_SERVICE" >/dev/null 2>&1 || true
fi
rm -f "$SYSTEMD_USER_DIR/$OLD_SERVICE"

cp "$PROJECT_DIR/systemd/$SERVICE_NAME" "$SYSTEMD_USER_DIR/$SERVICE_NAME"
systemctl --user daemon-reload
systemctl --user enable --now "$SERVICE_NAME"
systemctl --user status "$SERVICE_NAME" --no-pager || true
