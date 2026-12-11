#!/bin/bash
set -u
cd "$(dirname "$0")" || exit 1

# Ensure Finder double-click finds Homebrew / usr/local / nvm Node.js on macOS (Apple Silicon & Intel)
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin:$HOME/.fnm/current/bin:$PATH"
if [ -d "$HOME/.nvm/versions/node" ]; then
  LATEST_NVM_BIN="$(ls -d "$HOME/.nvm/versions/node"/*/bin 2>/dev/null | sort -V | tail -n 1)"
  [ -n "$LATEST_NVM_BIN" ] && export PATH="$LATEST_NVM_BIN:$PATH"
fi

PORT=8765
URL="http://127.0.0.1:${PORT}/web/v3/index.html"

echo "=============================================================="
echo "   积木特工队 · 生态岛学习工作台（macOS 一键启动）"
echo "=============================================================="
echo ""

is_port_listening() {
  lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1
}

open_when_ready() {
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    if is_port_listening; then
      open "$URL"
      return
    fi
    sleep 0.25
  done
  open "$URL"
}

if is_port_listening; then
  echo "[提示] ${PORT} 端口服务已在运行，正在为你打开浏览器..."
  open "$URL"
  exit 0
fi

if command -v node >/dev/null 2>&1; then
  echo "[已检测到 Node.js，正在启动生态岛服务，保持此窗口打开即可游玩...]"
  open_when_ready &
  node scripts/serve-v3.js "$PORT"
  exit 0
fi

if command -v python3 >/dev/null 2>&1; then
  echo "[已检测到 Python 3，正在启动生态岛服务，保持此窗口打开即可游玩...]"
  open_when_ready &
  python3 scripts/serve-v3.py "$PORT"
  exit 0
fi

echo "[提示] 未检测到 Node.js 或 Python 3，请先安装 Node.js v20+ 或 Python 3 后重试！"
read -n 1 -s -r -p "按任意键退出..."
echo ""
