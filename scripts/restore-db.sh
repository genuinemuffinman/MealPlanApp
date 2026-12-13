#!/usr/bin/env sh
set -eu

FILE="${1:-}"
if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
  echo "Usage: $0 BACKUP_FILE.dump.gz" >&2
  exit 1
fi
if [ "${CONFIRM_RESTORE:-}" != "YES" ]; then
  echo "Refusing restore. Set CONFIRM_RESTORE=YES after verifying the backup and target database." >&2
  exit 1
fi
if [ ! -f .env ]; then
  echo "Missing .env; run this from the deployment directory." >&2
  exit 1
fi

gzip -t "$FILE"
printf 'Restoring %s into the configured MealPlan database...\n' "$FILE"
gunzip -c "$FILE" | docker compose exec -T db pg_restore \
  --clean --if-exists --no-owner --no-privileges -U mealplan -d mealplan -
printf 'Restore completed. Run curl http://127.0.0.1:${APP_PORT:-3000}/api/health and the alpha smoke checklist.\n'
