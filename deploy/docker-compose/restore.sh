#!/usr/bin/env bash
#
# Restores a backup made by backup.sh into an AdamRMS Docker Compose install, replacing its current database and
# uploaded files. Run it from the folder that holds docker-compose.yml, with the containers running:
#
#   ./restore.sh backups/adamrms-20270131-030000
#
# Guide: https://open-source.adam-rms.com/docs/v1/hosting/backups

set -euo pipefail

BACKUP="${1:-}"
if [[ -z "$BACKUP" || ! -f "$BACKUP/database.sql.gz" ]]; then
    echo "Usage: ./restore.sh <backup folder>   (a folder made by backup.sh, containing database.sql.gz)" >&2
    exit 2
fi
BACKUP="$(cd "$BACKUP" && pwd)"
cd "$(dirname "${BASH_SOURCE[0]}")"

if [[ "${2:-}" != "--yes" ]]; then
    echo "This replaces the AdamRMS database and uploaded files with the backup in:"
    echo "    $BACKUP"
    read -r -p "Everything added since that backup will be lost. Type yes to continue: " ANSWER
    [[ "$ANSWER" == "yes" ]] || { echo "Nothing was changed."; exit 1; }
fi

# Stop AdamRMS so nothing is written while the database is replaced
docker compose stop adamrms

gzip -dc "$BACKUP/database.sql.gz" \
    | docker compose exec -T db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -u root "$MYSQL_DATABASE"'

if [[ -f "$BACKUP/files.tar.gz" ]]; then
    # A short-lived container with the same volume and user as AdamRMS, so the files end up with the right owner
    docker compose run --rm -T --no-deps --entrypoint sh adamrms -c 'find /var/www/html/storage -mindepth 1 -delete && tar -xzf - -C /var/www/html/storage' \
        < "$BACKUP/files.tar.gz"
fi

# Starting AdamRMS applies any database changes that newer versions need
docker compose up -d
echo "Restored from $BACKUP"
