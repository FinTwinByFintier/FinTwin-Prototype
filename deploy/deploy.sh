#!/usr/bin/env bash
# FinTwin — deploy the current working tree to the server (run from the repo root):
#   SERVER=root@1.2.3.4 SSH_KEY=~/.ssh/id_ed25519_fintwin bash deploy/deploy.sh
# Copies the source (no node_modules, .git, .env or build output), installs
# dependencies, builds the API and web app on the server, and restarts the API.
set -euo pipefail

SERVER="${SERVER:?set SERVER=root@IP}"
SSH_KEY="${SSH_KEY:-$HOME/.ssh/id_ed25519_fintwin}"
SSH="ssh -i $SSH_KEY -o IdentitiesOnly=yes"

echo "==> Upload source"
rsync -az --delete -e "$SSH" \
  --exclude node_modules --exclude .git --exclude dist --exclude .env --exclude '.env.*' \
  --exclude .DS_Store --exclude '*.zip' \
  --include 'attached_assets/' --include 'attached_assets/*.svg' --exclude 'attached_assets/*' \
  ./ "$SERVER:/opt/fintwin/app/"

echo "==> Install, build and restart on the server"
$SSH "$SERVER" bash -s <<'REMOTE'
set -euo pipefail
cd /opt/fintwin/app
chown -R fintwin:fintwin /opt/fintwin/app
sudo -u fintwin -H bash -c '
  set -euo pipefail
  cd /opt/fintwin/app
  export CI=true
  pnpm install --frozen-lockfile --prefer-offline --reporter=append-only 2>&1 | tail -3
  pnpm --filter @workspace/api-server run build 2>&1 | tail -2
  NODE_ENV=production BASE_PATH=/ pnpm --filter @workspace/fintwin run build 2>&1 | grep -E "built in|error" || true
'
rsync -a --delete /opt/fintwin/app/artifacts/fintwin/dist/public/ /opt/fintwin/web/
chown -R root:www-data /opt/fintwin/web
find /opt/fintwin/web -type d -exec chmod 755 {} + ; find /opt/fintwin/web -type f -exec chmod 644 {} +
systemctl restart fintwin-api
sleep 3
systemctl is-active fintwin-api
curl -fsS http://127.0.0.1:8080/api/healthz && echo
REMOTE
echo "==> Deployed"
