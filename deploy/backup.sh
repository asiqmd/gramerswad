#!/bin/sh
# Nightly backup (runs in the "backup" service): database (custom format, restore with pg_restore)
# and uploaded photos, every day at 03:00 Asia/Dhaka (21:00 UTC). Old files are pruned.
set -u
KEEP="${BACKUP_KEEP_DAYS:-14}"

backup() {
  stamp=$(date -u +%Y%m%d-%H%M)
  if pg_dump -Fc -f "/backups/db-$stamp.dump.part" && mv "/backups/db-$stamp.dump.part" "/backups/db-$stamp.dump"; then
    tar -czf "/backups/uploads-$stamp.tar.gz" -C /uploads . || echo "$(date -u) uploads archive failed"
    find /backups -name 'db-*.dump' -mtime +"$KEEP" -delete
    find /backups -name 'uploads-*.tar.gz' -mtime +"$KEEP" -delete
    echo "$(date -u) backup ok: db-$stamp.dump"
  else
    rm -f "/backups/db-$stamp.dump.part"
    echo "$(date -u) BACKUP FAILED"
  fi
}

mkdir -p /backups
[ "${1:-}" = "now" ] && { backup; exit 0; }
while true; do
  now=$(date -u +%s)
  next=$(( (now / 86400) * 86400 + 21 * 3600 ))
  [ "$next" -le "$now" ] && next=$((next + 86400))
  sleep $((next - now))
  backup
done
