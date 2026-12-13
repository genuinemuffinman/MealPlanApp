#!/usr/bin/env sh
set -eu

FILE="${1:-}"
if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
  echo "Usage: $0 BACKUP_FILE.dump.gz" >&2
  exit 1
fi
if [ ! -f .env ]; then
  echo "Missing .env; run this from the deployment directory." >&2
  exit 1
fi

POSTGRES_PASSWORD="$(sed -n 's/^POSTGRES_PASSWORD=//p' .env | tail -n 1)"
if [ -z "$POSTGRES_PASSWORD" ]; then
  echo "POSTGRES_PASSWORD is empty in .env" >&2
  exit 1
fi

gzip -t "$FILE"
# Decompress before asking pg_restore to inspect the custom archive.
DUMP_FILE="$(mktemp)"
LIST_FILE="$(mktemp)"
cleanup() { rm -f "$DUMP_FILE" "$LIST_FILE"; }
trap cleanup EXIT HUP INT TERM
gunzip -c "$FILE" > "$DUMP_FILE"
# Use the Compose database container so the documented host prerequisites need
# only Docker and Compose, not a separately installed PostgreSQL client.
POSTGRES_PASSWORD="$POSTGRES_PASSWORD" docker compose exec -T db pg_restore --list - < "$DUMP_FILE" > "$LIST_FILE"
grep -q 'meal_plan_entries' "$LIST_FILE" || { echo "Backup is missing meal_plan_entries" >&2; exit 1; }
grep -q 'auth_sessions' "$LIST_FILE" || { echo "Backup is missing auth_sessions" >&2; exit 1; }
printf 'Backup integrity verified: %s\n' "$FILE"
