#!/usr/bin/env bash
# FinTwin — one-time (idempotent) server setup for Ubuntu/Debian. Run as root:
#   PUBLIC_IP=1.2.3.4 bash setup-server.sh
# Installs Node, pnpm, PostgreSQL, nginx; creates the app user, database and secrets;
# configures TLS, firewall, SSH hardening, fail2ban, automatic security updates.
set -euo pipefail

PUBLIC_IP="${PUBLIC_IP:?set PUBLIC_IP}"
APP_USER=fintwin
APP_HOME=/opt/fintwin
ENV_DIR=/etc/fintwin
ENV_FILE=$ENV_DIR/fintwin.env
NODE_MAJOR=24
PNPM_VERSION=9.15.9
export DEBIAN_FRONTEND=noninteractive

log() { printf '\n==> %s\n' "$*"; }
[ "$(id -u)" -eq 0 ] || { echo "Run as root"; exit 1; }

log "Swap (the build needs more than 1 GB of memory)"
if ! swapon --show | grep -q /swapfile; then
  [ -f /swapfile ] || { fallocate -l 2G /swapfile; chmod 600 /swapfile; mkswap /swapfile >/dev/null; }
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
echo 'vm.swappiness = 10' > /etc/sysctl.d/80-swap.conf

log "System packages"
apt-get update -q
apt-get -y -q -o Dpkg::Options::=--force-confold upgrade
apt-get install -y -q curl ca-certificates gnupg ufw fail2ban unattended-upgrades apt-listchanges \
  nginx postgresql openssl rsync cron socat

log "Node.js $NODE_MAJOR + pnpm $PNPM_VERSION"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" != "$NODE_MAJOR" ]; then
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
  apt-get install -y -q nodejs
fi
npm install -g --no-fund --no-audit "pnpm@$PNPM_VERSION" >/dev/null
node -v; pnpm -v

log "App user and directories"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --home-dir "$APP_HOME/home" --shell /usr/sbin/nologin "$APP_USER"
install -d -o root -g root -m 755 "$APP_HOME"
install -d -o "$APP_USER" -g "$APP_USER" -m 750 "$APP_HOME/home" "$APP_HOME/app"
install -d -o root -g www-data -m 755 "$APP_HOME/web"
install -d -o root -g "$APP_USER" -m 750 "$ENV_DIR"
install -d -o root -g root -m 700 "$ENV_DIR/tls"
install -d -m 755 /var/www/acme

log "PostgreSQL database"
systemctl enable --now postgresql
DB_PASS=""
[ -f "$ENV_FILE" ] && DB_PASS="$(sed -n 's#^DATABASE_URL=postgres://fintwin:\([^@]*\)@.*#\1#p' "$ENV_FILE")"
[ -n "$DB_PASS" ] || DB_PASS="$(openssl rand -hex 24)"
sudo -u postgres psql -v ON_ERROR_STOP=1 -q <<SQL
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'fintwin') THEN
    CREATE ROLE fintwin LOGIN PASSWORD '$DB_PASS';
  ELSE
    ALTER ROLE fintwin LOGIN PASSWORD '$DB_PASS';
  END IF;
END \$\$;
SQL
sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='fintwin'" | grep -q 1 \
  || sudo -u postgres createdb -O fintwin fintwin
# PostgreSQL listens on localhost only (Debian/Ubuntu default); make it explicit.
PG_CONF="$(sudo -u postgres psql -tAc 'SHOW config_file')"
grep -qE "^listen_addresses\s*=\s*'localhost'" "$PG_CONF" || { echo "listen_addresses = 'localhost'" >> "$PG_CONF"; systemctl restart postgresql; }

log "Environment file ($ENV_FILE)"
if [ ! -f "$ENV_FILE" ]; then
  umask 077
  cat > "$ENV_FILE" <<ENV
NODE_ENV=production
HOST=127.0.0.1
PORT=8080
DATABASE_URL=postgres://fintwin:$DB_PASS@127.0.0.1:5432/fintwin
SESSION_SECRET=$(openssl rand -hex 48)
# false = the password-reset link is never shown on screen (no email service yet).
DEMO_MODE=false
RUN_MIGRATIONS=true
LOG_LEVEL=info
ENV
fi
chown root:"$APP_USER" "$ENV_FILE"; chmod 640 "$ENV_FILE"

log "API service"
install -m 644 "$(dirname "$0")/fintwin-api.service" /etc/systemd/system/fintwin-api.service
systemctl daemon-reload
systemctl enable fintwin-api >/dev/null

log "TLS certificate"
if [ ! -s "$ENV_DIR/tls/fullchain.pem" ]; then
  # Temporary self-signed certificate so nginx can start; replaced below if Let's Encrypt succeeds.
  openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=$PUBLIC_IP" \
    -addext "subjectAltName=IP:$PUBLIC_IP" \
    -keyout "$ENV_DIR/tls/privkey.pem" -out "$ENV_DIR/tls/fullchain.pem" 2>/dev/null
fi

log "nginx"
cat > /etc/nginx/snippets/fintwin-proxy.conf <<'NGX'
proxy_http_version 1.1;
proxy_set_header Connection "";
proxy_set_header Host $host;
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_read_timeout 60s;
proxy_hide_header X-Powered-By;
NGX
sed "s/__PUBLIC_IP__/$PUBLIC_IP/g" "$(dirname "$0")/nginx-fintwin.conf" > /etc/nginx/sites-available/fintwin
# nginx ≥ 1.25.1 uses "http2 on;" instead of "listen … http2".
if dpkg --compare-versions "$(nginx -v 2>&1 | sed 's#.*/##; s# .*##')" ge 1.25.1; then
  sed -i -e 's/ ssl http2 default_server;/ ssl default_server;/' \
         -e '/listen \[::\]:443 ssl default_server;/a\    http2 on;' /etc/nginx/sites-available/fintwin
fi
ln -sf /etc/nginx/sites-available/fintwin /etc/nginx/sites-enabled/fintwin
rm -f /etc/nginx/sites-enabled/default
sed -i 's/^\s*#\?\s*server_tokens .*/\tserver_tokens off;/' /etc/nginx/nginx.conf
[ -f "$APP_HOME/web/index.html" ] || echo '<!doctype html><title>FinTwin</title><p>Deploying…</p>' > "$APP_HOME/web/index.html"
nginx -t
systemctl enable --now nginx
systemctl reload nginx

log "Firewall (ufw): SSH (rate-limited), HTTP, HTTPS only"
ufw --force reset >/dev/null
ufw default deny incoming
ufw default allow outgoing
ufw limit 22/tcp comment 'SSH (rate-limited)'
ufw allow 80/tcp comment 'HTTP (redirect + certificate challenge)'
ufw allow 443/tcp comment 'HTTPS'
ufw --force enable
ufw status verbose

log "Let's Encrypt certificate for the IP address (short-lived, auto-renewed)"
if [ ! -d /root/.acme.sh ]; then
  curl -fsSL https://get.acme.sh | sh >/dev/null 2>&1 || true
fi
if [ -x /root/.acme.sh/acme.sh ]; then
  /root/.acme.sh/acme.sh --set-default-ca --server letsencrypt >/dev/null
  if /root/.acme.sh/acme.sh --issue --server letsencrypt -d "$PUBLIC_IP" --cert-profile shortlived \
       --days 3 -w /var/www/acme --keylength ec-256 ${ACME_FORCE:+--force}; then :; fi
  if [ -s "/root/.acme.sh/${PUBLIC_IP}_ecc/fullchain.cer" ]; then
    /root/.acme.sh/acme.sh --install-cert -d "$PUBLIC_IP" --ecc \
      --key-file "$ENV_DIR/tls/privkey.pem" --fullchain-file "$ENV_DIR/tls/fullchain.pem" \
      --reloadcmd "systemctl reload nginx"
  fi
fi
openssl x509 -in "$ENV_DIR/tls/fullchain.pem" -noout -issuer -enddate

log "SSH hardening"
if [ -s /root/.ssh/authorized_keys ]; then
  cat > /etc/ssh/sshd_config.d/00-fintwin-hardening.conf <<'SSH'
PermitRootLogin prohibit-password
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
PermitEmptyPasswords no
MaxAuthTries 3
LoginGraceTime 30
X11Forwarding no
AllowAgentForwarding no
ClientAliveInterval 300
ClientAliveCountMax 2
SSH
  sshd -t
  # Ubuntu 24.04+ starts sshd on demand (ssh.socket); new connections read the new config.
  systemctl reload ssh 2>/dev/null || systemctl reload sshd 2>/dev/null || true
else
  echo "!! No SSH key in /root/.ssh/authorized_keys — password login left enabled to avoid a lock-out."
fi

log "fail2ban"
cat > /etc/fail2ban/jail.d/fintwin.local <<'F2B'
[DEFAULT]
bantime = 1h
findtime = 10m
maxretry = 5
backend = systemd

[sshd]
enabled = true

[nginx-limit-req]
enabled = true
port = http,https
logpath = /var/log/nginx/error.log
backend = auto
maxretry = 10
F2B
systemctl enable --now fail2ban
systemctl restart fail2ban

log "Automatic security updates"
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'APT'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
APT
systemctl enable --now unattended-upgrades >/dev/null

log "Kernel network hardening"
cat > /etc/sysctl.d/90-fintwin.conf <<'SYS'
net.ipv4.tcp_syncookies = 1
net.ipv4.conf.all.rp_filter = 1
net.ipv4.conf.default.rp_filter = 1
net.ipv4.conf.all.accept_redirects = 0
net.ipv4.conf.default.accept_redirects = 0
net.ipv6.conf.all.accept_redirects = 0
net.ipv6.conf.default.accept_redirects = 0
net.ipv4.conf.all.send_redirects = 0
net.ipv4.conf.all.accept_source_route = 0
net.ipv6.conf.all.accept_source_route = 0
net.ipv4.icmp_echo_ignore_broadcasts = 1
kernel.kptr_restrict = 2
kernel.dmesg_restrict = 1
fs.protected_hardlinks = 1
fs.protected_symlinks = 1
SYS
sysctl --system >/dev/null

log "Done. Deploy the app with deploy/deploy.sh from your computer."
