#!/bin/sh
# Scheduler for the app's maintenance endpoints (runs in the "cron" service).
# Courier status sync every 30 minutes; cleanup once a day.
set -u
APP="${APP_URL:-http://app:3000}"
call() {
  curl -fsS -m "$2" -H "Authorization: Bearer $CRON_SECRET" "$APP$1" || echo "$(date -u) $1 failed"
  echo
}
sleep 60   # let the app start
n=0
while true; do
  call /api/cron/courier-sync 280
  if [ $((n % 48)) -eq 0 ]; then call /api/cron/cleanup 60; fi
  n=$((n + 1))
  sleep 1800
done
