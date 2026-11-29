# FinTwin — setup

## What runs where
| Part | Path | Port |
|---|---|---|
| Web app (React + Vite) | `artifacts/fintwin` | 5173 locally (20425 on Replit) |
| API (Express 5) | `artifacts/api-server` | 8080 |
| Database schema + migrations (Drizzle) | `lib/db` | — |
| Calculation engine + EN/AR message catalog | `lib/core` | — |
| OpenAPI contract → Zod + client (Orval) | `lib/api-spec` → `lib/api-zod`, `lib/api-client-react` | — |

The web app calls the API on the same origin under `/api`. Locally Vite proxies `/api` to `http://localhost:8080`; on Replit the path router sends `/api` to the API service.

## Environment variables
See `.env.example`. Names: `DATABASE_URL`, `SESSION_SECRET`, `PORT`, `DEMO_MODE`, `RUN_MIGRATIONS`, `TEST_DATABASE_URL` (tests only).

- `DEMO_MODE=true` (default) shows the one-time password-reset link on screen, labeled "Demo — normally sent by email". Set it to `false` once a real email service exists.
- `SESSION_SECRET` is required when `NODE_ENV=production`.

## Run locally
Requirements: Node 24+, pnpm 9, PostgreSQL 14+.

```bash
pnpm install
cp .env.example .env            # then edit DATABASE_URL / SESSION_SECRET
createdb fintwin                # and createdb fintwin_test for the API tests
pnpm run dev                    # API on :8080 (runs migrations + seeds the demo account) and web on :5173
```
Open http://localhost:5173.

## Database
- Schema: `lib/db/src/schema/index.ts`. Money columns are `numeric(14,3)`; every table has `created_at` / `updated_at`.
- Migrations live in `lib/db/migrations`. The API applies pending migrations automatically on start (`RUN_MIGRATIONS=false` to skip).
- Apply manually: `pnpm run db:migrate`. After changing the schema: `pnpm run db:generate` (creates a new SQL migration).

## Demo account
The API creates it on start if missing.

- **Email:** `demo@fintwin.app`
- **Password:** `FinTwinDemo2026`
- Or click **Continue with Sanad for Enterprises (demo)** on the log-in page — a simulated screen that signs into the same account.

The demo business ("Petra Supplies LLC", registration 200006) is fictional. Its open-banking and JoFotara data are demo imports. **Reset demo data** in the user menu restores it; from the command line: `pnpm run seed`.

Demo registry numbers: **200001–200020** (any other number is "not found"). Demo checkout card: **4242 4242 4242 4242**.

## Tests and checks
```bash
pnpm run typecheck     # all packages
pnpm run build         # typecheck + build everything
pnpm run test          # engine unit tests (lib/core) + API integration tests (needs TEST_DATABASE_URL)
```

## Run on Replit
1. Import the ZIP as a Repl (keep `.replit`, `replit.md`, the `artifacts/*/.replit-artifact` files, `scripts/`).
2. Add the PostgreSQL tool (provides `DATABASE_URL`) and a Secret `SESSION_SECRET`.
3. Press **Run**. The API service runs `pnpm --filter @workspace/api-server run dev` (port 8080) and the web service `pnpm --filter @workspace/fintwin run dev` (port 20425). Migrations and the demo account are created on the API's first start.
4. Deploy: the existing artifact configs build the API (`node artifacts/api-server/dist/index.mjs`, `NODE_ENV=production`) and serve the web app's static build.

## Configuration constants
- **All prices** live in `lib/core/src/config.ts` (`PLANS`): monthly price, price per financial statement set, price per extra Pro simulation, and what each plan includes (temporary values until the team confirms). The API serves them at `GET /api/config`; the web app never hard-codes a price.
- `BANK_MONITORING_JOD_PER_MSME_MONTH` (5 JOD) — config only, no business-facing screen.
- `PRO_SIMULATION_WINDOW_MINUTES` (60) — one Pro simulation = one press of "Run"; the scenario stays open this long.
- Demo checkout: `DEMO_TEST_CARD` (4242 4242 4242 4242), `DEMO_OTP` (123456), 3 code attempts, 60 s resend. Only the card brand and last 4 digits are stored.
- Consent versions, upload limits: same file.

## Production server (Ubuntu, no domain)
Files in `deploy/`: `setup-server.sh` (one-time, idempotent), `deploy.sh` (each release), `nginx-fintwin.conf`, `fintwin-api.service`.

1. Install your SSH key once: `ssh-copy-id -i ~/.ssh/id_ed25519_fintwin.pub root@SERVER_IP`
2. Set up the server:
   `rsync -az -e "ssh -i ~/.ssh/id_ed25519_fintwin" deploy/ root@SERVER_IP:/root/fintwin-deploy/`
   `ssh -i ~/.ssh/id_ed25519_fintwin root@SERVER_IP 'cd /root/fintwin-deploy && PUBLIC_IP=SERVER_IP bash setup-server.sh'`
3. Deploy (and redeploy after every change): `SERVER=root@SERVER_IP bash deploy/deploy.sh`

What the setup does:
- **App:** nginx serves the web app and proxies `/api` to the API on 127.0.0.1:8080 (systemd service `fintwin-api`, unprivileged `fintwin` user, sandboxed). PostgreSQL listens on localhost only, with its own random password.
- **Secrets:** in `/etc/fintwin/fintwin.env` (generated, mode 640). `DEMO_MODE=false` on the server, so password-reset links are never shown on screen.
- **HTTPS:** a Let's Encrypt certificate for the IP address (short-lived, renewed automatically by acme.sh every 3 days); HTTP redirects to HTTPS.
- **Firewall (ufw):** only 22 (rate-limited), 80 and 443 are open.
- **SSH:** key login only (no passwords; root only with a key), 3 tries per connection.
- **fail2ban:** jails for SSH and for repeated nginx rate-limit hits.
- **nginx:** security headers (HSTS, CSP, frame/sniffing protection, referrer and permissions policy); rate limits on log-in, sign-up and password reset (10/min) and on the API; no version banners.
- **Updates:** automatic security updates; kernel network hardening; 2 GB swap so the build fits in 1 GB of RAM.

Useful commands on the server: `systemctl status fintwin-api`, `journalctl -u fintwin-api -f`, `ufw status`, `fail2ban-client status sshd`.
