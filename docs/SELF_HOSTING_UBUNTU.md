# Self-hosting on Ubuntu Server

This alpha is designed for a private Ubuntu Server VM. It uses a configured administrator username/password and server-side sessions for the single household. Keep it on a trusted LAN/VPN or place it behind HTTPS and an authenticated reverse proxy before exposing it beyond the homelab.

## Prerequisites

- Ubuntu Server 22.04 LTS or newer
- A VM with at least 2 GB RAM and 10 GB free disk for the initial alpha
- A fixed LAN address or DNS name for the VM
- SSH access with a sudo-capable account
- Git
- Docker Engine and the Docker Compose plugin
- Node.js 22 or newer, used to generate the administrator password hash and session secret

Install Docker using Docker's official Ubuntu instructions, then verify:

```bash
git --version
docker --version
docker compose version
node --version
```

## Deploy the alpha

```bash
sudo mkdir -p /opt/mealplan-web
sudo chown "$USER":"$USER" /opt/mealplan-web
cd /opt/mealplan-web
git clone YOUR_REPOSITORY_URL .
cp .env.example .env
chmod 600 .env
```

Edit `.env`, replace the example database password with a long random value, and set the administrator credentials. Generate the password hash and session secret with the included helper:

```bash
node scripts/generate-password-hash.mjs 'a-long-administrator-password'
nano .env
```

Copy the two generated values into `.env`, set `MEALPLAN_ADMIN_USERNAME`, and keep `.env` readable only by the deployment operator.

Start the application:

```bash
docker compose up -d --build
docker compose ps
curl http://127.0.0.1:3000/api/health
```

A healthy response is JSON containing `{"status":"ok"}`. The production session cookie is HTTPS-only: use the published port for local health checks, but terminate HTTPS at a reverse proxy and sign in through its `https://` URL.

## Firewall

Only allow the application port from the LAN or trusted VPN. If UFW is enabled and the VM is on a trusted LAN:

```bash
sudo ufw allow from 192.168.1.0/24 to any port 3000 proto tcp
sudo ufw status
```

Replace the subnet with the actual homelab network. Do not open port 3000 directly to the public internet; use HTTPS and a hardened reverse proxy for broader access.

## Updates

Back up first, then pull and rebuild:

```bash
cd /opt/mealplan-web
./scripts/backup-db.sh
 git pull --ff-only
docker compose up -d --build
docker compose ps
```

The PostgreSQL data is stored in the named `mealplan-db` Docker volume and is not removed by `docker compose down`. Do not use `docker compose down -v` unless you intentionally want to delete all alpha data.

## Backups and restore

Create a timestamped compressed PostgreSQL custom-format dump and verify its integrity:

```bash
./scripts/backup-db.sh /opt/mealplan-backups
./scripts/verify-backup.sh /opt/mealplan-backups/mealplan-YYYYMMDD-HHMMSS.dump.gz
```

The script reads the database password from `.env` and writes a `.dump.gz` file. It validates the gzip stream, writes atomically, and sets mode `600`. Copy verified backups off the VM periodically and retain enough history to recover from an unnoticed bad update.

To restore into the running database, verify the archive and explicitly confirm the destructive operation:

```bash
./scripts/verify-backup.sh /opt/mealplan-backups/mealplan-YYYYMMDD-HHMMSS.dump.gz
CONFIRM_RESTORE=YES ./scripts/restore-db.sh /opt/mealplan-backups/mealplan-YYYYMMDD-HHMMSS.dump.gz
```

The restore helper refuses to run without `CONFIRM_RESTORE=YES` and uses `pg_restore --clean --if-exists`. Always create a fresh backup before replacing a live database. Test restores on a separate database or VM before relying on them.

For scheduled off-host backups, run the backup and verification from a protected system timer or cron job, then copy only verified `.dump.gz` files to storage that is separate from the VM. Keep `.env` and database credentials out of the backup destination's web-accessible paths.

For a restore drill, first create a disposable separate Compose deployment or VM with its own `.env` and database volume. Run the restore command from that deployment so the helper targets the disposable `db` service; do not use the live deployment for a test restore.

## Logs and troubleshooting

```bash
docker compose logs -f app
docker compose logs -f db
docker compose ps
curl -i http://127.0.0.1:3000/api/health
```

If the app reports that the database is unreachable, confirm the `db` container is healthy and that the `DATABASE_URL` host is `db`, not `localhost`, inside Compose.

If the page is not reachable remotely, check the VM's IP, UFW rules, hypervisor network mode, and whether the port is published with `docker compose ps`.

## Authentication and credential rotation

Google authentication and multi-household authorization are intentionally future work. To rotate the administrator credential, generate a new password hash, update `.env`, and recreate the app container. Existing sessions remain valid until expiry; revoke all active sessions during a maintenance window with:

```bash
docker compose exec db psql -U mealplan -d mealplan -c 'DELETE FROM auth_sessions;'
```

The database already keeps household ownership fields so a future identity layer can replace the fixed `default` household without replacing the recipe, pantry, or meal-plan concepts.
