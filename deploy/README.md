# Deploying gramerswad.com on a VPS

One server runs everything with Docker Compose: PostgreSQL, the Next.js app, Caddy (automatic HTTPS), a scheduler for courier sync, and nightly backups.

**Server:** Ubuntu 24.04, 2 vCPU / 4 GB RAM is plenty to start. Install Docker Engine with the Compose plugin.

## First deploy

1. Point the DNS **A records** for `gramerswad.com` and `www.gramerswad.com` at the server's IP.
2. Copy the project to the server, for example `/srv/gramerswad`.
3. `cp .env.example .env` and fill in every `CHANGE_ME` (generate secrets with `openssl rand -hex 32`). Use the same password in `POSTGRES_PASSWORD` and `DATABASE_URL`.
4. Start it:
   ```bash
   docker compose up -d --build
   ```
   The `migrate` service applies the database migrations and seeds districts, delivery zones, settings, policy pages and the owner account, then exits. The app starts after it finishes.
5. Open `https://gramerswad.com/admin`, sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, then change the password under **My account**.
6. In **Settings**, fill in the store details (hotline, address, trade licence, TIN, DBID). In **Delivery zones**, check the fees.

## Steadfast

- Portal → API: copy the API key and secret into `STEADFAST_API_KEY` and `STEADFAST_SECRET_KEY`.
- Portal → Webhook: callback URL `https://gramerswad.com/api/courier/steadfast`, auth token = `STEADFAST_WEBHOOK_TOKEN`.
- The webhook updates orders the moment Steadfast reports a change. The `cron` service also checks every open parcel every 30 minutes, so a missed webhook is caught up.

## Updating

```bash
git pull            # or copy the new files
docker compose up -d --build
```
Migrations run automatically before the new app starts. Orders and photos live in Docker volumes and are not touched.

## Backups

The `backup` service writes `backups/db-YYYYMMDD-HHMM.dump` and `backups/uploads-….tar.gz` every night at 03:00 Bangladesh time and keeps `BACKUP_KEEP_DAYS` days. **Copy the `backups/` folder off the server regularly**: a backup on the same disk does not survive a lost server.

Take a backup right now:
```bash
docker compose exec backup sh /usr/local/bin/backup.sh now
```

Restore the database from a dump (stops the shop briefly):
```bash
docker compose stop app
docker compose exec -T db pg_restore -U gramerswad -d gramerswad --clean --if-exists < backups/db-20261204-2100.dump
docker compose up -d --force-recreate app
```
`--force-recreate` starts the app with an empty page cache, so the shop shows the restored data straight away.

Restore photos:
```bash
docker compose run --rm -v "$PWD/backups:/b" --entrypoint sh app -c "tar -xzf /b/uploads-20261204-2100.tar.gz -C /app/uploads"
```

## Useful commands

```bash
docker compose ps                    # what is running
docker compose logs -f app           # app logs
docker compose logs cron             # courier sync results
docker compose exec db psql -U gramerswad gramerswad
```

## Health

`GET /api/health` returns `{"ok":true}` when the app can reach the database; Docker uses it for the container health check. `/api/cron/*` is blocked at Caddy and only reachable inside the Docker network.
