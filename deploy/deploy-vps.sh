#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/adslivetv}"
SERVER_IP="93.127.141.254"

echo "==> Updating system packages and installing Nginx, curl, git, ufw..."
sudo apt-get update -y
sudo apt-get install -y curl git nginx ufw build-essential

if ! command -v node >/dev/null 2>&1 || [ "$(node -v | cut -d. -f1 | tr -d 'v')" -lt 20 ]; then
  echo "==> Installing Node.js 22 LTS..."
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

if ! command -v pm2 >/dev/null 2>&1; then
  echo "==> Installing PM2 globally..."
  sudo npm install -g pm2
fi

echo "==> Preparing application directory at ${APP_DIR}..."
sudo mkdir -p "${APP_DIR}"
sudo chown -R "$USER:$USER" "${APP_DIR}"

if [ -d "$(pwd)/.git" ] || [ -f "$(pwd)/package.json" ]; then
  if [ "$(pwd)" != "${APP_DIR}" ]; then
    rsync -av --exclude node_modules --exclude dist . "${APP_DIR}/"
  fi
fi

cd "${APP_DIR}"

if [ ! -f ".env" ]; then
  cp .env.example .env
  echo "Created .env from .env.example — remember to fill in your secrets in ${APP_DIR}/.env"
fi

echo "==> Installing Node dependencies and building frontend (/dist)..."
npm install
npm run build

echo "==> Configuring Nginx for ${SERVER_IP}..."
sudo cp "${APP_DIR}/deploy/nginx-adslivetv.conf" /etc/nginx/sites-available/adslivetv
sudo ln -sf /etc/nginx/sites-available/adslivetv /etc/nginx/sites-enabled/adslivetv
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl enable nginx
sudo systemctl restart nginx

echo "==> Opening firewall ports (22, 80, 443, 3000)..."
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw allow 3000/tcp
sudo ufw --force enable

echo "==> Starting AdSLiveTv with PM2..."
pm2 start ecosystem.config.cjs --update-env || pm2 restart adslivetv --update-env
pm2 save
pm2 startup systemd -u "$USER" --hp "$HOME" || true

echo "==> Health verification..."
sleep 2
curl -fsS http://127.0.0.1:3000/health
echo ""
echo "Deployment complete on http://${SERVER_IP} (and http://${SERVER_IP}:3000)"
