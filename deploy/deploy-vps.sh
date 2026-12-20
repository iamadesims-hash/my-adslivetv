#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/adslivetv}"
SERVER_IP="93.127.141.254"

echo "==> [1/7] Installing system prerequisites (Nginx, curl, git, rsync, ufw)..."
sudo apt-get update -y
sudo apt-get install -y curl git rsync nginx ufw build-essential

if ! command -v node >/dev/null 2>&1 || [ "$(node -v | cut -d. -f1 | tr -d 'v')" -lt 20 ]; then
  echo "==> [2/7] Installing Node.js 22 LTS..."
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

if ! command -v pm2 >/dev/null 2>&1; then
  echo "==> [3/7] Installing PM2 process manager..."
  sudo npm install -g pm2
fi

echo "==> [4/7] Syncing application files cleanly to ${APP_DIR}..."
sudo mkdir -p "${APP_DIR}"
sudo chown -R "$USER:$USER" "${APP_DIR}"

if [ -f "$(pwd)/package.json" ] && [ "$(pwd)" != "${APP_DIR}" ]; then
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
    . "${APP_DIR}/"
fi

cd "${APP_DIR}"

if [ ! -f ".env" ]; then
  cp .env.example .env
  echo "Created ${APP_DIR}/.env from .env.example — fill in your live API keys & admin credentials."
fi
chmod 600 "${APP_DIR}/.env" || true

echo "==> [5/7] Clean install & production frontend build..."
rm -rf dist node_modules/.vite
npm install --no-audit --no-fund
node scripts/check-ip-assets.mjs
npm run lint
npm run build

echo "==> [6/7] Configuring Nginx for app.adslivetv.xyz, adslivetv.xyz & ${SERVER_IP}..."
sudo cp "${APP_DIR}/deploy/nginx-adslivetv.conf" /etc/nginx/sites-available/adslivetv
sudo ln -sf /etc/nginx/sites-available/adslivetv /etc/nginx/sites-enabled/adslivetv
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl enable nginx
sudo systemctl restart nginx

sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw allow 3000/tcp
sudo ufw --force enable

echo "==> [7/7] Starting PM2 process & verifying endpoints..."
pm2 startOrReload ecosystem.config.cjs --update-env
pm2 save
pm2 startup systemd -u "$USER" --hp "$HOME" || true

sleep 2
curl -fsS http://127.0.0.1:3000/health
echo ""
curl -fsS -H "Host: app.adslivetv.xyz" -o /dev/null -w "app.adslivetv.xyz HTTP %{http_code}\n" http://127.0.0.1/
curl -fsS -H "Host: adslivetv.xyz" -o /dev/null -w "adslivetv.xyz HTTP %{http_code}\n" http://127.0.0.1/
curl -fsS -H "Host: adslivetv.xyz" -o /dev/null -w "adslivetv.xyz /ads.txt HTTP %{http_code}\n" http://127.0.0.1/ads.txt
curl -fsS -H "Host: adslivetv.xyz" -o /dev/null -w "adslivetv.xyz /rewards HTTP %{http_code}\n" http://127.0.0.1/rewards
echo "adslivetv.xyz /api/ads/admin/overview => HTTP $(curl -s -H 'Host: adslivetv.xyz' -o /dev/null -w '%{http_code}' http://127.0.0.1/api/ads/admin/overview) (expected 404)"
echo "adslivetv.xyz /api/earnings/admin/overview => HTTP $(curl -s -H 'Host: adslivetv.xyz' -o /dev/null -w '%{http_code}' http://127.0.0.1/api/earnings/admin/overview) (expected 404)"
echo "Clean deployment finished for app.adslivetv.xyz, adslivetv.xyz, and http://${SERVER_IP}"
