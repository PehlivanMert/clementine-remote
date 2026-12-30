#!/usr/bin/env bash
set -euo pipefail
systemctl --user status feishin-web-remote.service --no-pager || true
curl -fsS http://127.0.0.1:8000/api/system/info 2>/dev/null || echo "Backend unreachable"
