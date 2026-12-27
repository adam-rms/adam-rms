#!/bin/bash

# This file is used by the docker container to build the database schema and seed the database with initial data

# Stop at the first command that fails, so the server is never started on a database that failed to migrate
set -euo pipefail

cd /var/www/html

# Validate expected environment variables
echo "AdamRMS - Checking for Environment Variables"
if [[ ! -v DB_HOSTNAME ]] || [[ ! -v DB_DATABASE ]] || [[ ! -v DB_USERNAME ]] || [[ ! -v DB_PASSWORD ]]; then
    echo "AdamRMS - Expected Environment Variables not set"
    exit 1
fi

# Wait for the database to accept connections, for at most DB_WAIT_SECONDS (default 60)
echo "AdamRMS - Waiting for the database"
DB_WAIT_SECONDS="${DB_WAIT_SECONDS:-60}"
DB_WAIT_UNTIL=$((SECONDS + DB_WAIT_SECONDS))
until DB_ERROR=$(php -r '
    mysqli_report(MYSQLI_REPORT_OFF);
    $db = mysqli_init();
    $db->options(MYSQLI_OPT_CONNECT_TIMEOUT, 5);
    if (!@$db->real_connect(getenv("DB_HOSTNAME"), getenv("DB_USERNAME"), getenv("DB_PASSWORD"), getenv("DB_DATABASE"), (int) (getenv("DB_PORT") ?: 3306))) {
        echo mysqli_connect_error();
        exit(1);
    }
'); do
    if ((SECONDS >= DB_WAIT_UNTIL)); then
        echo "AdamRMS - Could not connect to the database after ${DB_WAIT_SECONDS} seconds: ${DB_ERROR}"
        exit 1
    fi
    sleep 2
done

# Database migration & seed
echo "AdamRMS - Starting Migration Script"

php vendor/bin/phinx migrate -e production
php vendor/bin/phinx seed:run -e production

# Say which settings come from environment variables, and warn about any that can't be used (never stops the start)
php bin/config.php check || true

APACHE_ARGUMENTS=()
if [[ "${DEV_MODE:-}" == 'true' ]]; then
    echo "AdamRMS - Running in DEV MODE"
    # Lets docker/apache.conf turn on OPcache's check for changed files
    APACHE_ARGUMENTS+=(-DADAMRMS_DEV_MODE)
fi

# Start Server. exec replaces this script with Apache, so that Apache receives the container's stop signal and
# shuts down cleanly, rather than being killed once docker's stop timeout runs out
echo "AdamRMS - Starting Apache2"
exec apache2-foreground "${APACHE_ARGUMENTS[@]}"
