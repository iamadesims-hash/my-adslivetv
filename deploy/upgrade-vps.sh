#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/adslivetv}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/adslivetv}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_DIR="${BACKUP_ROOT}/${TIMESTAMP}"

echo "==> [1/6] Backing up live .env and persistent wallet/movie databases to ${BACKUP_DIR}..."
mkdir -p "${BACKUP_DIR}/adsgamon" "${BACKUP_DIR}/adsmoviehub"
if [ -f "${APP_DIR}/.env" ]; then
  cp "${APP_DIR}/.env" "${BACKUP_DIR}/.env"
fi
if [ -d "${APP_DIR}/server/adsgamon/data" ]; then
  cp -a "${APP_DIR}/server/adsgamon/data/." "${BACKUP_DIR}/adsgamon/" || true
fi
if [ -d "${APP_DIR}/server/adsmoviehub/data" ]; then
  cp -a "${APP_DIR}/server/adsmoviehub/data/." "${BACKUP_DIR}/adsmoviehub/" || true
fi

if [ -f "$(pwd)/package.json" ] && [ "$(pwd)" != "${APP_DIR}" ]; then
  echo "==> [2/6] Syncing updated source cleanly into ${APP_DIR} (preserving .env & live DBs)..."
  rsync -av --delete \
    --exclude 'node_modules' \
    --exclude 'dist' \
    --exclude '.env' \
    --exclude '.env.*' \
    --exclude 'server/adsgamon/data' \
    --exclude 'server/adsmoviehub/data' \
    . "${APP_DIR}/"
else
  echo "==> [2/6] Running in ${APP_DIR}; checking git updates if repository exists..."
  cd "${APP_DIR}"
  if [ -d ".git" ]; then
    git pull --ff-only
  fi
fi

cd "${APP_DIR}"

echo "==> [3/6] Cleaning stale build caches and installing dependencies..."
rm -rf dist node_modules/.vite
npm install --no-audit --no-fund
npm run lint
npm run build

echo "==> [4/6] Refreshing Nginx config for app.adslivetv.xyz & adslivetv.xyz..."
sudo cp "${APP_DIR}/deploy/nginx-adslivetv.conf" /etc/nginx/sites-available/adslivetv
sudo ln -sf /etc/nginx/sites-available/adslivetv /etc/nginx/sites-enabled/adslivetv
sudo nginx -t
sudo systemctl reload nginx

echo "==> [5/6] Zero-downtime PM2 reload + flush old logs..."
pm2 startOrReload ecosystem.config.cjs --update-env
pm2 save

echo "==> [6/6] Running post-upgrade smoke checks..."
sleep 2
curl -fsS http://127.0.0.1:3000/health
echo ""
curl -fsS -H "Host: app.adslivetv.xyz" -o /dev/null -w "SPA app.adslivetv.xyz => HTTP %{http_code}\n" http://127.0.0.1/
curl -fsS -H "Host: adslivetv.xyz" -o /dev/null -w "SPA adslivetv.xyz     => HTTP %{http_code}\n" http://127.0.0.1/
curl -fsS -o /dev/null -w "AdSGamOn API          => HTTP %{http_code}\n" http://127.0.0.1:3000/api/adsgamon/bootstrap
curl -fsS -o /dev/null -w "AdSMovieHub API       => HTTP %{http_code}\n" http://127.0.0.1:3000/api/moviehub/bootstrap
echo "Upgrade complete. Backup saved at ${BACKUP_DIR}."
