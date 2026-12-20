#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/adslivetv}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/adslivetv}"
SERVER_IP="93.127.141.254"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_DIR="${BACKUP_ROOT}/${TIMESTAMP}"

echo "==> [1/7] Ensuring Node 22+, PM2, Nginx, and rsync are installed..."
if ! command -v nginx >/dev/null 2>&1 || ! command -v rsync >/dev/null 2>&1 || ! command -v curl >/dev/null 2>&1; then
  sudo apt-get update -y
  sudo apt-get install -y curl git rsync nginx ufw build-essential
fi

if ! command -v node >/dev/null 2>&1 || [ "$(node -v | cut -d. -f1 | tr -d 'v')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

if ! command -v pm2 >/dev/null 2>&1; then
  sudo npm install -g pm2
fi

echo "==> [2/7] Backing up live .env and persistent databases to ${BACKUP_DIR}..."
mkdir -p "${BACKUP_DIR}/adsgamon" "${BACKUP_DIR}/adsgamon-games" "${BACKUP_DIR}/adsgamon-multiplayer" "${BACKUP_DIR}/adsgamon-casino" "${BACKUP_DIR}/adshearmusic" "${BACKUP_DIR}/adsmoviehub" "${BACKUP_DIR}/casino" "${BACKUP_DIR}/ads" "${BACKUP_DIR}/earnings-express" "${BACKUP_DIR}/vip-governance"
mkdir -p "${APP_DIR}/server/adsgamon/data" "${APP_DIR}/server/adsgamon-games/data" "${APP_DIR}/server/adsgamon-multiplayer/data" "${APP_DIR}/server/adsgamon-casino/data" "${APP_DIR}/server/adshearmusic/data" "${APP_DIR}/server/adsmoviehub/data" "${APP_DIR}/server/casino/data" "${APP_DIR}/server/ads/data" "${APP_DIR}/server/earnings-express/data" "${APP_DIR}/server/vip-governance/data"
if [ -f "${APP_DIR}/.env" ]; then
  cp "${APP_DIR}/.env" "${BACKUP_DIR}/.env"
fi
if [ -d "${APP_DIR}/server/adsgamon/data" ]; then
  cp -a "${APP_DIR}/server/adsgamon/data/." "${BACKUP_DIR}/adsgamon/" || true
fi
if [ -d "${APP_DIR}/server/adsgamon-games/data" ]; then
  cp -a "${APP_DIR}/server/adsgamon-games/data/." "${BACKUP_DIR}/adsgamon-games/" || true
fi
if [ -d "${APP_DIR}/server/adsgamon-multiplayer/data" ]; then
  cp -a "${APP_DIR}/server/adsgamon-multiplayer/data/." "${BACKUP_DIR}/adsgamon-multiplayer/" || true
fi
if [ -d "${APP_DIR}/server/adsgamon-casino/data" ]; then
  cp -a "${APP_DIR}/server/adsgamon-casino/data/." "${BACKUP_DIR}/adsgamon-casino/" || true
fi
if [ -d "${APP_DIR}/server/adshearmusic/data" ]; then
  cp -a "${APP_DIR}/server/adshearmusic/data/." "${BACKUP_DIR}/adshearmusic/" || true
fi
if [ -d "${APP_DIR}/server/adsmoviehub/data" ]; then
  cp -a "${APP_DIR}/server/adsmoviehub/data/." "${BACKUP_DIR}/adsmoviehub/" || true
fi
if [ -d "${APP_DIR}/server/casino/data" ]; then
  cp -a "${APP_DIR}/server/casino/data/." "${BACKUP_DIR}/casino/" || true
fi
if [ -d "${APP_DIR}/server/ads/data" ]; then
  cp -a "${APP_DIR}/server/ads/data/." "${BACKUP_DIR}/ads/" || true
fi
if [ -d "${APP_DIR}/server/earnings-express/data" ]; then
  cp -a "${APP_DIR}/server/earnings-express/data/." "${BACKUP_DIR}/earnings-express/" || true
fi
if [ -d "${APP_DIR}/server/vip-governance/data" ]; then
  cp -a "${APP_DIR}/server/vip-governance/data/." "${BACKUP_DIR}/vip-governance/" || true
fi

if [ -f "$(pwd)/package.json" ] && [ "$(pwd)" != "${APP_DIR}" ]; then
  echo "==> [3/7] Syncing updated folders cleanly into ${APP_DIR} (preserving .env & live DBs)..."
  rsync -av --delete \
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
    . "${APP_DIR}/"
else
  echo "==> [3/7] Running inside ${APP_DIR}; pulling git updates if repository exists..."
  cd "${APP_DIR}"
  if [ -d ".git" ]; then
    git pull --ff-only
  fi
fi

cd "${APP_DIR}"

# Remove legacy AdminMovieHubManager location if left behind by non-rsync uploads
rm -f "${APP_DIR}/src/pages/admin/AdminMovieHubManager.tsx"

# Ensure .env exists and append any newly introduced keys from .env.example without overwriting existing values
if [ ! -f ".env" ]; then
  cp .env.example .env
  echo "Created .env from .env.example — remember to configure live secrets."
else
  while IFS= read -r line; do
    if [[ "$line" =~ ^([A-Z0-9_]+)= ]]; then
      key="${BASH_REMATCH[1]}"
      if ! grep -q "^${key}=" .env; then
        echo "$line" >> .env
      fi
    fi
  done < .env.example
  if grep -qE '^APP_URL="?(https?://(www\.)?adslivetv\.xyz)/?"?$' .env; then
    sed -i 's|^APP_URL=.*|APP_URL="https://app.adslivetv.xyz"|' .env
  fi
fi
chmod 600 "${APP_DIR}/.env" || true

echo "==> [4/7] Cleaning stale build caches, installing packages, IP-checking, type-checking & building..."
rm -rf dist node_modules/.vite
npm install --no-audit --no-fund
node scripts/check-ip-assets.mjs
npm run lint
npm run build

echo "==> [5/7] Checking Nginx vhost (preserving Certbot SSL config if already active)..."
if [ ! -f /etc/nginx/sites-available/adslivetv ] || ! grep -q "ssl_certificate" /etc/nginx/sites-available/adslivetv; then
  sudo cp "${APP_DIR}/deploy/nginx-adslivetv.conf" /etc/nginx/sites-available/adslivetv
  sudo ln -sf /etc/nginx/sites-available/adslivetv /etc/nginx/sites-enabled/adslivetv
  sudo rm -f /etc/nginx/sites-enabled/default
fi
sudo nginx -t
sudo systemctl enable nginx
sudo systemctl reload nginx

echo "==> [6/7] Zero-downtime PM2 reload + flush old logs..."
pm2 startOrReload ecosystem.config.cjs --update-env
pm2 save

echo "==> [7/7] Running post-upgrade health, MovieHub full-film sync & domain smoke checks..."
sleep 2
curl -fsS http://127.0.0.1:3000/health
echo ""
curl -fsS -X POST -H "Content-Type: application/json" -d '{"force":true}' http://127.0.0.1:3000/api/moviehub/sync >/dev/null || true
curl -fsS -H "Host: app.adslivetv.xyz" -o /dev/null -w "SPA app.adslivetv.xyz => HTTP %{http_code}\n" http://127.0.0.1/
curl -fsS -H "Host: adslivetv.xyz" -o /dev/null -w "SPA adslivetv.xyz     => HTTP %{http_code}\n" http://127.0.0.1/
curl -fsS -H "Host: adslivetv.xyz" -o /dev/null -w "Public /casino        => HTTP %{http_code}\n" http://127.0.0.1/casino
curl -fsS -H "Host: adslivetv.xyz" -o /dev/null -w "Public /marketplace   => HTTP %{http_code}\n" http://127.0.0.1/marketplace
curl -fsS -H "Host: adslivetv.xyz" -o /dev/null -w "Public /rewards       => HTTP %{http_code}\n" http://127.0.0.1/rewards
curl -fsS -H "Host: adslivetv.xyz" -o /dev/null -w "Public /ads.txt       => HTTP %{http_code}\n" http://127.0.0.1/ads.txt
echo "adslivetv.xyz /admin  => HTTP $(curl -s -H 'Host: adslivetv.xyz' -o /dev/null -w '%{http_code}' http://127.0.0.1/admin) (expected 404)"
echo "adslivetv.xyz API adm => HTTP $(curl -s -H 'Host: adslivetv.xyz' -o /dev/null -w '%{http_code}' http://127.0.0.1/api/casino/admin/overview) (expected 404)"
echo "adslivetv.xyz EarnAdm => HTTP $(curl -s -H 'Host: adslivetv.xyz' -o /dev/null -w '%{http_code}' http://127.0.0.1/api/earnings/admin/overview) (expected 404)"
echo "adslivetv.xyz AdsAdm  => HTTP $(curl -s -H 'Host: adslivetv.xyz' -o /dev/null -w '%{http_code}' http://127.0.0.1/api/ads/admin/overview) (expected 404)"
curl -fsS -H "Host: app.adslivetv.xyz" -o /dev/null -w "MovieHub Admin        => HTTP %{http_code}\n" http://127.0.0.1/moviehub-admin
curl -fsS -H "Host: app.adslivetv.xyz" -o /dev/null -w "Games Admin           => HTTP %{http_code}\n" http://127.0.0.1/games-admin
curl -fsS -H "Host: app.adslivetv.xyz" -o /dev/null -w "Multiplayer Admin     => HTTP %{http_code}\n" http://127.0.0.1/multiplayer-admin
curl -fsS -H "Host: app.adslivetv.xyz" -o /dev/null -w "Casino Hub (/casino)  => HTTP %{http_code}\n" http://127.0.0.1/casino
curl -fsS -H "Host: app.adslivetv.xyz" -o /dev/null -w "Casino Hub Admin      => HTTP %{http_code}\n" http://127.0.0.1/casino-admin
curl -fsS -H "Host: app.adslivetv.xyz" -o /dev/null -w "HearMusic Admin       => HTTP %{http_code}\n" http://127.0.0.1/hearmusic-admin
curl -fsS -H "Host: app.adslivetv.xyz" -o /dev/null -w "Operations Vouchers   => HTTP %{http_code}\n" http://127.0.0.1/operations/vouchers
curl -fsS -H "Host: app.adslivetv.xyz" -o /dev/null -w "Master Admin          => HTTP %{http_code}\n" http://127.0.0.1/admin
curl -fsS -H "Host: app.adslivetv.xyz" -o /dev/null -w "Administrator Panel   => HTTP %{http_code}\n" http://127.0.0.1/administrator-panel
curl -fsS -H "Host: app.adslivetv.xyz" -o /dev/null -w "Manager Panel         => HTTP %{http_code}\n" http://127.0.0.1/manager-panel
curl -fsS -o /dev/null -w "ESPN Direct Streams   => HTTP %{http_code}\n" http://127.0.0.1:3000/api/streams/transponders
curl -fsS -o /dev/null -w "ESPN Live Events      => HTTP %{http_code}\n" http://127.0.0.1:3000/api/espn/live-events
curl -fsS -o /dev/null -w "AdSGamOn API          => HTTP %{http_code}\n" http://127.0.0.1:3000/api/adsgamon/bootstrap
curl -fsS -o /dev/null -w "VIP Governance API    => HTTP %{http_code}\n" http://127.0.0.1:3000/api/vip-governance/bootstrap
curl -fsS -o /dev/null -w "AdSGamOn Games API    => HTTP %{http_code}\n" http://127.0.0.1:3000/api/adsgamon-games/bootstrap
curl -fsS -o /dev/null -w "Multiplayer API       => HTTP %{http_code}\n" http://127.0.0.1:3000/api/adsgamon-multiplayer/bootstrap
curl -fsS -o /dev/null -w "Live Tables (7) API   => HTTP %{http_code}\n" http://127.0.0.1:3000/api/adsgamon-casino/bootstrap
curl -fsS -o /dev/null -w "Casino Hub (12) API   => HTTP %{http_code}\n" http://127.0.0.1:3000/api/casino/games
curl -fsS -o /dev/null -w "Casino Jackpot API    => HTTP %{http_code}\n" http://127.0.0.1:3000/api/casino/jackpot
curl -fsS -o /dev/null -w "AdSHearMusic API      => HTTP %{http_code}\n" http://127.0.0.1:3000/api/hearmusic/bootstrap
curl -fsS -o /dev/null -w "AdSMovieHub API       => HTTP %{http_code}\n" http://127.0.0.1:3000/api/moviehub/bootstrap
curl -fsS -o /dev/null -w "MovieHub DirectStream => HTTP %{http_code}\n" http://127.0.0.1:3000/api/moviehub/direct-streams
echo "Clean update & upgrade complete on ${SERVER_IP} (adslivetv.xyz frontend-only | app.adslivetv.xyz full platform + isolated admin). Backup: ${BACKUP_DIR}"
