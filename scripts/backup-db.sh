#!/usr/bin/env sh
set -eu

OUT_DIR="${1:-./backups}"
mkdir -p "$OUT_DIR"
if [ ! -f .env ]; then
  echo "Missing .env; copy .env.example and set POSTGRES_PASSWORD" >&2
  exit 1
fi

POSTGRES_PASSWORD="$(sed -n 's/^POSTGRES_PASSWORD=//p' .env | tail -n 1)"
if [ -z "$POSTGRES_PASSWORD" ]; then
  echo "POSTGRES_PASSWORD is empty in .env" >&2
  exit 1
fi

STAMP="$(date -u +%Y%m%d-%H%M%S)"
FILE="$OUT_DIR/mealplan-$STAMP.dump.gz"
RAW_FILE="$(mktemp "$OUT_DIR/.mealplan-$STAMP.XXXXXX.dump")"
TEMP_FILE="$(mktemp "$OUT_DIR/.mealplan-$STAMP.XXXXXX.dump.gz")"
cleanup() { rm -f "$RAW_FILE" "$TEMP_FILE"; }
trap cleanup EXIT HUP INT TERM

# Keep pg_dump outside a pipeline so POSIX sh cannot hide its exit status.
POSTGRES_PASSWORD="$POSTGRES_PASSWORD" docker compose exec -T db pg_dump \
  -Fc --no-owner --no-privileges -U mealplan -d mealplan > "$RAW_FILE"
# Validate the custom archive inside the database container before publishing it.
POSTGRES_PASSWORD="$POSTGRES_PASSWORD" docker compose exec -T db pg_restore --list - < "$RAW_FILE" > /dev/null
gzip -c "$RAW_FILE" > "$TEMP_FILE"
gzip -t "$TEMP_FILE"
[ -s "$TEMP_FILE" ] || { echo "Backup is empty" >&2; exit 1; }
chmod 600 "$TEMP_FILE"
mv -f "$TEMP_FILE" "$FILE"
rm -f "$RAW_FILE"
trap - EXIT HUP INT TERM
printf 'Backup written to %s\n' "$FILE"
