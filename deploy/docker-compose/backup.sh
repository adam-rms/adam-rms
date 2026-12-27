#!/usr/bin/env bash
#
# Backs up an AdamRMS Docker Compose install: the database and the uploaded files.
# Run it from the folder that holds docker-compose.yml:
#
#   ./backup.sh                 # writes to ./backups/adamrms-<date>-<time>/
#   ./backup.sh /mnt/usb        # writes to /mnt/usb/adamrms-<date>-<time>/
#
# Set BACKUP_KEEP_DAYS to also delete backups in that folder that are older than that many days, for example in cron:
#   0 3 * * * cd /opt/adamrms && BACKUP_KEEP_DAYS=14 ./backup.sh
#
# Restore one with ./restore.sh. Guide: https://open-source.adam-rms.com/docs/v1/hosting/backups

set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

TARGET_ROOT="${1:-./backups}"
TARGET="${TARGET_ROOT%/}/adamrms-$(date +%Y%m%d-%H%M%S)"
umask 077
mkdir -p "$TARGET"

# -T: no terminal, so the output can be piped. The password is passed in the environment inside the container.
docker compose exec -T db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -u root --single-transaction --routines --triggers --no-tablespaces "$MYSQL_DATABASE"' \
    | gzip > "$TARGET/database.sql.gz"

docker compose exec -T adamrms tar -czf - -C /var/www/html/storage . > "$TARGET/files.tar.gz"

# A dump that stopped half way has no completion marker, and must not be mistaken for a backup
LAST_LINE="$(gzip -dc "$TARGET/database.sql.gz" | tail -n 1)"
if [[ "$LAST_LINE" != *"Dump completed"* ]]; then
    echo "The database backup is incomplete. See the messages above." >&2
    exit 1
fi

if [[ -n "${BACKUP_KEEP_DAYS:-}" ]]; then
    find "${TARGET_ROOT%/}" -maxdepth 1 -type d -name 'adamrms-*' -mtime "+${BACKUP_KEEP_DAYS}" -exec rm -rf {} +
fi

echo "Backup written to $TARGET"
