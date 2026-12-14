#!/usr/bin/env bash
# Hermes start hook — make sure the Bitcoin Playbook server is running.
#
# Wired to the `on_session_open` shell hook, which fires once each time a client
# (Desktop, CLI, TUI) creates or opens a local session.
#
# Contract with Hermes shell hooks:
#   - the command is argv-split and spawned with shell=False; on Windows a
#     command that starts with an existing .sh file is run through Git Bash
#     (CreateProcess has no shebang support), which is what this relies on
#   - a JSON payload arrives on stdin; it is not needed here and is not read
#   - stdout must be empty or valid JSON, so this prints nothing
#   - it must return fast and must never fail the agent: every path exits 0
#
# Idempotent by design: if the port already answers /healthz it does nothing, so
# repeated session opens cannot start duplicate servers.

set -u

PORT="${PLAYBOOK_PORT:-5173}"
ROOT="${PLAYBOOK_ROOT:-C:/Users/manoj/bitcoin-playbook}"
RUN_DIR="$ROOT/.run"
LOG="$RUN_DIR/server.log"
PIDFILE="$RUN_DIR/server.pid"

# 1. Already serving? Nothing to do. This is the common case.
if curl -fsS -m 2 "http://127.0.0.1:$PORT/healthz" >/dev/null 2>&1; then
  exit 0
fi

# 2. Find a Node runtime. Hermes ships its own under a VERSIONED directory, so
#    glob for it rather than hardcoding a version that an update would rename.
NODE_BIN=""
if command -v node >/dev/null 2>&1; then
  NODE_BIN="$(command -v node)"
else
  for candidate in \
    "${LOCALAPPDATA:-$HOME/AppData/Local}"/hermes/tools/node-*/node.exe \
    "/c/Program Files/nodejs/node.exe" \
    "/usr/bin/node" \
    "/usr/local/bin/node"; do
    if [ -x "$candidate" ]; then
      NODE_BIN="$candidate"
      break
    fi
  done
fi

# No runtime found: stay silent. A missing server must never break the agent.
[ -z "$NODE_BIN" ] && exit 0
[ -f "$ROOT/src/server.ts" ] || exit 0

# 3. Start it detached, so it outlives this hook subprocess.
mkdir -p "$RUN_DIR" 2>/dev/null || exit 0
cd "$ROOT" 2>/dev/null || exit 0
export PORT
nohup "$NODE_BIN" "$ROOT/src/server.ts" >>"$LOG" 2>&1 &
MSYS_PID=$!
disown 2>/dev/null || true

# Record the WINDOWS pid, not the MSYS one: $! is an MSYS pid and taskkill
# cannot use it. ps -W maps MSYS pid -> WINPID (column 4).
WIN_PID=""
if command -v ps >/dev/null 2>&1; then
  WIN_PID="$(ps -W 2>/dev/null | awk -v p="$MSYS_PID" '$1 == p { print $4; exit }')"
fi
echo "${WIN_PID:-$MSYS_PID}" >"$PIDFILE" 2>/dev/null || true

# 4. Give it a moment to bind, so the very first page load after startup works.
for _ in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS -m 1 "http://127.0.0.1:$PORT/healthz" >/dev/null 2>&1; then
    break
  fi
  sleep 0.3
done

exit 0
