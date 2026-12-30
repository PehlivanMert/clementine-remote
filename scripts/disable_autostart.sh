#!/usr/bin/env bash
set -euo pipefail
systemctl --user disable --now feishin-web-remote.service >/dev/null 2>&1 || true
rm -f "$HOME/.config/systemd/user/feishin-web-remote.service"
systemctl --user daemon-reload
echo "feishin-web-remote.service disabled and removed."
