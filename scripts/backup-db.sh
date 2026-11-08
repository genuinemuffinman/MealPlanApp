#!/usr/bin/env sh
set -eu
OUT_DIR="${1:-./backups}"
mkdir -p "$OUT_DIR"
if [ ! -f .env ]; then echo "Missing .env; copy .env.example and set POSTGRES_PASSWORD" >&2; exit 1; fi
POSTGRES_PASSWORD="$(sed -n 's/^POSTGRES_PASSWORD=//p' .env | tail -n 1)"
if [ -z "$POSTGRES_PASSWORD" ]; then echo "POSTGRES_PASSWORD is empty in .env" >&2; exit 1; fi
STAMP="$(date -u +%Y%m%d-%H%M%S)"
FILE="$OUT_DIR/mealplan-$STAMP.sql.gz"
POSTGRES_PASSWORD="$POSTGRES_PASSWORD" docker compose exec -T db pg_dump -U mealplan -d mealplan | gzip > "$FILE"
printf 'Backup written to %s\n' "$FILE"
