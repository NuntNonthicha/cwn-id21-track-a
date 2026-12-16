#!/usr/bin/env bash
set -Eeuo pipefail

# FastAPI YOLO serving cluster for the Track A c1/c2/c3 measurements.
# Run from any directory. The service module defaults to main:app in this dir.

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
RUN_DIR="${SERVE_RUN_DIR:-${SCRIPT_DIR}/.run}"
NGINX_CONFIG_DIR="${NGINX_CONFIG_DIR:-${RUN_DIR}/nginx}"
LOG_DIR="${SERVE_LOG_DIR:-${SCRIPT_DIR}/../../../results/serving}"   # app/ai/serve -> hw/results/serving
PORT_BASE_GPU0=8101
PORT_BASE_GPU1=8201
PORTS_PER_GPU="${PORTS_PER_GPU:-4}"
MAX_BATCH="${MAX_BATCH:-32}"
MAX_WAIT_MS="${MAX_WAIT_MS:-5}"
SERVE_MODULE="${SERVE_MODULE:-main:app}"
SERVE_HOST="${SERVE_HOST:-127.0.0.1}"
NGINX_BIN="${NGINX_BIN:-nginx}"

mkdir -p "$RUN_DIR" "$NGINX_CONFIG_DIR" "$LOG_DIR"

die() { printf 'cluster.sh: %s\n' "$*" >&2; exit 1; }

check_uint() {
  [[ "$2" =~ ^[0-9]+$ ]] && (( 10#$2 >= ${3:-1} )) || die "$1 must be an integer >= ${3:-1}"
}

require_nginx() {
  command -v "$NGINX_BIN" >/dev/null 2>&1 || die "nginx not found (NGINX_BIN=$NGINX_BIN)"
  local version
  version="$("$NGINX_BIN" -v 2>&1 | sed -nE 's#.*nginx/([0-9]+)\.([0-9]+)(\.[0-9]+)?.*#\1 \2#p')"
  [[ -n "$version" ]] || die "cannot determine NGINX version"
  local major minor
  read -r major minor <<<"$version"
  (( major > 1 || (major == 1 && minor >= 18) )) || die "NGINX >= 1.18 required; found $major.$minor"
}

write_nginx_config() {
  local variant="$1"; shift
  local api_key="${AI_API_KEY:-}"
  [[ -n "$api_key" ]] || die "set AI_API_KEY before starting NGINX"
  # Keep substitution safe for an nginx quoted string and reject control chars.
  [[ "$api_key" =~ ^[A-Za-z0-9._~:-]+$ ]] || die "AI_API_KEY may contain only letters, digits, dot, underscore, tilde, colon, and hyphen"
  local upstreams="$*" config="$NGINX_CONFIG_DIR/nginx_${variant}.conf"
  cat >"$config" <<'NGINX_TEMPLATE'
worker_processes auto;
pid __PID_PATH__;
error_log __ERROR_LOG__ warn;
events { worker_connections 4096; }
http {
    client_max_body_size 32m;
    log_format hw '$request_id|$msec|$upstream_addr|$upstream_response_time|$request_time|$status|$request_method|$uri|hw-21a-49ym0p';
    access_log __ACCESS_LOG__ hw;
    upstream sitegate_ai {
        least_conn;
__UPSTREAMS__
    }
    server {
        listen 8080;
        server_name _;
        if ($http_authorization != "Bearer __API_KEY__") { return 401; }
        location / {
            proxy_pass http://sitegate_ai;
            proxy_http_version 1.1;
            proxy_set_header Host $host;
            proxy_set_header Connection "";
            proxy_set_header X-Request-Id $request_id;
            proxy_request_buffering off;
            proxy_next_upstream error timeout non_idempotent;
            proxy_next_upstream_tries 8;
            add_header X-Request-Id $request_id always;
            # $upstream_addr can contain comma-separated values after retries.
            add_header X-Upstream $upstream_addr always;
        }
    }
}
NGINX_TEMPLATE
  python3 - "$config" "$api_key" "$RUN_DIR/nginx.pid" "$LOG_DIR/nginx_access.log" "$LOG_DIR/nginx_error.log" "$upstreams" <<'PY'
from pathlib import Path
import sys

path, key, pid, access, error, upstreams = sys.argv[1:]
data = Path(path).read_text()
for marker, value in {
    "__API_KEY__": key,
    "__PID_PATH__": pid,
    "__ACCESS_LOG__": access,
    "__ERROR_LOG__": error,
    "__UPSTREAMS__": upstreams,
}.items():
    data = data.replace(marker, value)
Path(path).write_text(data)
PY
  chmod 600 "$config"
  # Keep the active conventional filename available to tooling on the rented host.
  cp "$config" "$NGINX_CONFIG_DIR/nginx.conf"
  chmod 600 "$NGINX_CONFIG_DIR/nginx.conf"
  printf '%s\n' "$config"
}

start_worker() {
  local gpu="$1" port="$2" batch="$3" wait_ms="$4"
  local pid_file="$RUN_DIR/worker-${port}.pid" log_file="$RUN_DIR/worker-${port}.log"
  if [[ -f "$pid_file" ]] && kill -0 "$(<"$pid_file")" 2>/dev/null; then
    die "worker on port $port is already running (PID $(<"$pid_file"))"
  fi
  rm -f "$pid_file"
  (
    cd "$SCRIPT_DIR"
    nohup env CUDA_VISIBLE_DEVICES="$gpu" MAX_BATCH="$batch" MAX_WAIT_MS="$wait_ms" \
      BATCH_WAIT_MS="$wait_ms" PORT="$port" \
      python3 -m uvicorn "$SERVE_MODULE" --host "$SERVE_HOST" --port "$port" \
      >>"$log_file" 2>&1 &
    echo "$!" >"$pid_file"
  )
  printf 'GPU %s: port %s (MAX_BATCH=%s, MAX_WAIT_MS=%s, PID %s)\n' "$gpu" "$port" "$batch" "$wait_ms" "$(<"$pid_file")"
}

wait_ready() {
  # uvicorn opens the port only after main.py has loaded and warmed up the model.
  local port="$1" timeout="${READY_TIMEOUT_S:-180}" pid
  pid="$(<"$RUN_DIR/worker-${port}.pid")"
  for ((t=0; t<timeout; t++)); do
    python3 -c 'import sys,urllib.request; urllib.request.urlopen(sys.argv[1], timeout=2)' \
      "http://${SERVE_HOST}:${port}/healthz" 2>/dev/null && return 0
    kill -0 "$pid" 2>/dev/null || die "worker on port $port exited; see $RUN_DIR/worker-${port}.log"
    sleep 1
  done
  die "worker on port $port not ready after ${timeout}s; see $RUN_DIR/worker-${port}.log"
}

start_cluster() {
  local variant="$1" config p gpu port batch wait_ms
  check_uint PORTS_PER_GPU "$PORTS_PER_GPU" 1
  (( PORTS_PER_GPU <= 4 )) || die "PORTS_PER_GPU must be <= 4 (fixed upstream ports end at 8104/8204)"
  check_uint MAX_BATCH "$MAX_BATCH" 1
  check_uint MAX_WAIT_MS "$MAX_WAIT_MS" 0
  require_nginx

  # Stop only this script's previous NGINX instance before selecting a variant.
  if [[ -f "$RUN_DIR/nginx.pid" ]]; then
    local old_pid
    old_pid="$(<"$RUN_DIR/nginx.pid")"
    if kill -0 "$old_pid" 2>/dev/null; then
      "$NGINX_BIN" -s quit -p "$RUN_DIR/" -c "$NGINX_CONFIG_DIR/nginx_${variant}.conf" 2>/dev/null || kill "$old_pid" 2>/dev/null || true
      for _ in {1..50}; do kill -0 "$old_pid" 2>/dev/null || break; sleep .1; done
      kill -0 "$old_pid" 2>/dev/null && die "previous NGINX process did not stop"
    fi
    rm -f "$RUN_DIR/nginx.pid"
  fi

  # c1 and c2 share port 8101; tear down workers from the previous variant first.
  kill_gpu 0
  kill_gpu 1

  local -a ports=()
  case "$variant" in
    c1|c2) ports=(8101) ;;
    c3)
      for ((p=0; p<PORTS_PER_GPU; p++)); do ports+=("$((PORT_BASE_GPU0+p))"); done
      for ((p=0; p<PORTS_PER_GPU; p++)); do ports+=("$((PORT_BASE_GPU1+p))"); done
      ;;
  esac
  for port in "${ports[@]}"; do
    if (( port < 8200 )); then gpu=0; else gpu=1; fi
    batch="$MAX_BATCH"; wait_ms="$MAX_WAIT_MS"
    [[ "$variant" != c1 ]] || batch=1
    start_worker "$gpu" "$port" "$batch" "$wait_ms"
  done
  for port in "${ports[@]}"; do wait_ready "$port"; done

  local upstream_block=""
  for port in "${ports[@]}"; do upstream_block+="        server 127.0.0.1:${port} max_fails=1 fail_timeout=10s;"$'\n'; done
  config="$(write_nginx_config "$variant" "$upstream_block")"
  "$NGINX_BIN" -t -p "$RUN_DIR/" -c "$config"
  "$NGINX_BIN" -p "$RUN_DIR/" -c "$config"
  printf 'Started %s; NGINX config: %s\n' "$variant" "$config"
}

kill_gpu() {
  local gpu="$1" pid_file pid
  [[ "$gpu" == 0 || "$gpu" == 1 ]] || die "kill-gpu expects 0 or 1"
  local first=$(( gpu == 0 ? PORT_BASE_GPU0 : PORT_BASE_GPU1 ))
  for ((p=0; p<PORTS_PER_GPU; p++)); do
    port=$((first+p)); pid_file="$RUN_DIR/worker-${port}.pid"
    [[ -f "$pid_file" ]] || continue
    pid="$(<"$pid_file")"
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
      for _ in {1..50}; do kill -0 "$pid" 2>/dev/null || break; sleep .1; done
      kill -0 "$pid" 2>/dev/null && kill -9 "$pid" 2>/dev/null || true
      printf 'Stopped GPU %s worker port %s (PID %s)\n' "$gpu" "$port" "$pid"
    fi
    rm -f "$pid_file"
  done
}

usage() {
  cat <<'USAGE'
Usage:
  cluster.sh start c1|c2|c3
  cluster.sh kill-gpu 0|1
  cluster.sh stop

Requires: nginx >= 1.18 and pip install ultralytics==8.3.253 fastapi uvicorn python-multipart
Environment: AI_API_KEY (required), MODEL_PATH (required by main.py),
TRAIN_CONFIG (default <hw>/results/train/train-config.json), READY_TIMEOUT_S (default 180),
SERVE_MODULE (default main:app),
MAX_BATCH (default 32), MAX_WAIT_MS (default 5), PORTS_PER_GPU (default 4),
SERVE_RUN_DIR, SERVE_LOG_DIR, NGINX_BIN.
USAGE
}

case "${1:-}" in
  start)
    [[ $# == 2 && "$2" =~ ^c[123]$ ]] || { usage >&2; exit 2; }
    start_cluster "$2"
    ;;
  kill-gpu)
    [[ $# == 2 ]] || { usage >&2; exit 2; }
    kill_gpu "$2"
    ;;
  stop)
    kill_gpu 0
    kill_gpu 1
    if [[ -f "$RUN_DIR/nginx.pid" ]]; then
      pid="$(<"$RUN_DIR/nginx.pid")"
      kill -0 "$pid" 2>/dev/null && kill "$pid" 2>/dev/null || true
      rm -f "$RUN_DIR/nginx.pid"
    fi
    ;;
  *) usage >&2; exit 2 ;;
esac
