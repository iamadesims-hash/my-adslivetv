#!/usr/bin/env bash
set -euo pipefail

MEDIA_FILE="/var/www/adslivetv-media/fallback.mp4"
RTMP_TARGET="rtmp://127.0.0.1:1935/live/live"
HLS_MANIFEST="/var/www/adslivetv-hls/live.m3u8"

while true; do
  # Check if MediaMTX already has an active external publisher via its API (port 9997)
  ACTIVE_PUBLISHER=$(curl -sS http://127.0.0.1:9997/v3/paths/get/live 2>/dev/null | grep -o '"ready":true' || true)

  if [ -n "$ACTIVE_PUBLISHER" ]; then
    sleep 5
    continue
  fi

  echo "[$(date -Is)] No live OBS stream detected. Starting 24/7 fallback loop..."
  ffmpeg -re -stream_loop -1 -i "$MEDIA_FILE" \
    -c:v copy -c:a copy \
    -f flv "$RTMP_TARGET" || true

  sleep 3
done
