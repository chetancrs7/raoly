#!/usr/bin/env bash
#
# Dumps the production database to a gzipped SQL file and prunes old ones.
#   ./scripts/backup.sh
# Daily, from the deploy user's crontab:
#   0 3 * * * /opt/pm-platform/scripts/backup.sh >> /var/backups/pm-platform/backup.log 2>&1
# BACKUP_DIR (default /var/backups/pm-platform) and RETENTION_DAYS (14) override.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_DIR"

BACKUP_DIR="${BACKUP_DIR:-/var/backups/pm-platform}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
FILE="$BACKUP_DIR/pm-$(date -u +%Y%m%d-%H%M%S).sql.gz"
COMPOSE=(docker compose --env-file secrets.env -f docker-compose.prod.yml)

mkdir -p "$BACKUP_DIR"
umask 077 # the dump is as private as the database
echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Backing up to $FILE"

# pg_dump runs in the container with its own POSTGRES_* settings, so no
# secret is read into this shell. Portable: no owners or grants.
if ! "${COMPOSE[@]}" exec -T postgres sh -c \
  'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-privileges' \
  | gzip >"$FILE.partial"; then
  rm -f "$FILE.partial"
  echo "ERROR: pg_dump failed"
  exit 1
fi
if ! gzip -t "$FILE.partial" || [[ $(gzip -dc "$FILE.partial" | head -c 1 | wc -c) -eq 0 ]]; then
  rm -f "$FILE.partial"
  echo "ERROR: the dump is empty or corrupt"
  exit 1
fi
mv "$FILE.partial" "$FILE"
echo "✓ $(basename "$FILE") ($(du -h "$FILE" | cut -f1))"

find "$BACKUP_DIR" -name 'pm-*.sql.gz' -mtime "+$RETENTION_DAYS" -delete
echo "✓ Removed backups older than $RETENTION_DAYS days"
