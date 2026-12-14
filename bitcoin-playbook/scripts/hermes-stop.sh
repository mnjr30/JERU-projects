#!/usr/bin/env bash
# Stop the Bitcoin Playbook server that hermes-start.sh launched.
#
# The pidfile records the WINDOWS pid (not the MSYS pid), so taskkill can use it
# directly. Falls back to a port lookup if the pidfile is missing or stale.
#
# Usage: bash scripts/hermes-stop.sh

set -u

PORT="${PLAYBOOK_PORT:-5173}"
ROOT="${PLAYBOOK_ROOT:-C:/Users/manoj/bitcoin-playbook}"
PIDFILE="$ROOT/.run/server.pid"

PID=""
if [ -f "$PIDFILE" ]; then
  PID="$(tr -d '[:space:]' <"$PIDFILE")"
fi

# A stale pidfile is worse than none: verify the pid is actually ours.
if [ -n "$PID" ] && ! netstat -ano 2>/dev/null | grep -qE "TCP.*:$PORT[[:space:]].*LISTENING[[:space:]]+$PID$"; then
  PID=""
fi

if [ -z "$PID" ]; then
  PID="$(netstat -ano 2>/dev/null | grep -E "TCP.*:$PORT[[:space:]].*LISTENING" | awk '{print $NF}' | head -1)"
fi

if [ -z "$PID" ]; then
  echo "Nothing is listening on port $PORT."
  rm -f "$PIDFILE" 2>/dev/null || true
  exit 0
fi

if taskkill /PID "$PID" /F >/dev/null 2>&1; then
  echo "Stopped the server (pid $PID) on port $PORT."
  rm -f "$PIDFILE" 2>/dev/null || true
else
  echo "Could not stop pid $PID." >&2
  exit 1
fi
