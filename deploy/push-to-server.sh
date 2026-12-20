#!/usr/bin/env bash
set -euo pipefail

SERVER_USER="${SERVER_USER:-root}"
SERVER_IP="${SERVER_IP:-93.127.141.254}"
REMOTE_DIR="${REMOTE_DIR:-/var/www/adslivetv}"

echo "==> [1/3] Pre-flight local TypeScript & IP compliance check..."
if [ -d "node_modules" ]; then
  npm run lint
fi
node scripts/check-ip-assets.mjs

echo "==> [2/3] Pushing clean application files to ${SERVER_USER}@${SERVER_IP}:${REMOTE_DIR}..."
ssh "${SERVER_USER}@${SERVER_IP}" "mkdir -p ${REMOTE_DIR}"
rsync -avz --delete \
  --exclude 'node_modules' \
  --exclude 'dist' \
  --exclude '.git' \
  --exclude '.aistudio' \
  --exclude '.env' \
  --exclude '.env.*' \
  --exclude 'server/adsgamon/data' \
  --exclude 'server/adsgamon-games/data' \
  --exclude 'server/adsgamon-multiplayer/data' \
  --exclude 'server/adsgamon-casino/data' \
  --exclude 'server/adshearmusic/data' \
  --exclude 'server/adsmoviehub/data' \
  --exclude 'server/casino/data' \
  --exclude 'server/ads/data' \
  --exclude 'server/earnings-express/data' \
  --exclude 'server/vip-governance/data' \
  --exclude '*.log' \
  ./ "${SERVER_USER}@${SERVER_IP}:${REMOTE_DIR}/"

echo "==> [3/3] Running remote clean build & zero-downtime upgrade on ${SERVER_IP}..."
ssh "${SERVER_USER}@${SERVER_IP}" "cd ${REMOTE_DIR} && chmod +x deploy/*.sh && ./deploy/upgrade-vps.sh"

echo "==> Done! Live on http://${SERVER_IP}, https://app.adslivetv.xyz, and https://adslivetv.xyz"
