#!/usr/bin/env bash
# One-time bootstrap for a fresh Ubuntu 22.04 Lightsail instance.
# Usage: scp this file to the instance, then: sudo bash setup-instance.sh
set -euo pipefail

echo "==> Updating packages"
apt-get update -y
apt-get upgrade -y

echo "==> Installing Docker Engine + Compose plugin"
apt-get install -y ca-certificates curl gnupg
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | tee /etc/apt/sources.list.d/docker.list > /dev/null
apt-get update -y
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

echo "==> Creating deploy user"
if ! id -u deploy >/dev/null 2>&1; then
  useradd -m -s /bin/bash deploy
  usermod -aG docker deploy
fi

echo "==> Creating app directory"
mkdir -p /opt/tourism-planner
chown deploy:deploy /opt/tourism-planner

echo "==> Installing certbot"
apt-get install -y certbot

echo "==> Enabling UFW (80, 443, 22 only)"
apt-get install -y ufw
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo "==> Done. Next steps:"
echo "  1. As 'deploy', git clone the repo into /opt/tourism-planner"
echo "  2. Copy infra/docker/.env.example to infra/docker/.env and fill secrets"
echo "  3. Run certbot --nginx (or standalone) to provision TLS certs"
echo "  4. Run infra/lightsail/deploy.sh"
