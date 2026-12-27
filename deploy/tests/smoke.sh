#!/usr/bin/env bash
#
# Checks that an AdamRMS install works: waits for it to answer, completes the first-run form if it is shown, logs in
# as the default user and opens a page that needs the database.
#
#   deploy/tests/smoke.sh http://localhost:8080 [extra curl options, such as -k]

set -euo pipefail

BASE="${1:?Usage: smoke.sh <address> [curl options]}"
shift
JAR="$(mktemp)"
PAGE="$(mktemp)"

echo "Waiting for $BASE"
CODE=""
for _ in $(seq 1 90); do
    CODE="$(curl -s -o "$PAGE" -w '%{http_code}' "$@" "$BASE/" || true)"
    [[ "$CODE" == 200 || "$CODE" == 302 ]] && break
    sleep 5
done
[[ "$CODE" == 200 || "$CODE" == 302 ]] || { echo "No answer from $BASE (last status: $CODE)" >&2; exit 1; }

if grep -q settingUpConfigUsingConfigFormTwig "$PAGE"; then
    echo "Completing the first-run form"
    FIELDS=(-d settingUpConfigUsingConfigFormTwig=true)
    # Only the fields this version's form has
    ! grep -q 'name="ROOTURL"' "$PAGE" || FIELDS+=(--data-urlencode "ROOTURL=$BASE")
    ! grep -q 'name="TIMEZONE"' "$PAGE" || FIELDS+=(-d TIMEZONE=Europe/London)
    ! grep -q 'name="AUTH_SIGNUP_ENABLED"' "$PAGE" || FIELDS+=(-d AUTH_SIGNUP_ENABLED=Enabled)
    ! grep -q 'name="AUTH_JWTKey"' "$PAGE" || FIELDS+=(-d "AUTH_JWTKey=$(set +o pipefail; LC_ALL=C tr -dc 'A-Z0-9' < /dev/urandom | head -c 64)")
    if grep -q 'name="TELEMETRY_NANOID"' "$PAGE"; then
        FIELDS+=(-d "TELEMETRY_NANOID=$(grep -o 'name="TELEMETRY_NANOID" value="[^"]*"' "$PAGE" | cut -d'"' -f4)")
    fi
    curl -s -o /dev/null "$@" "$BASE/" "${FIELDS[@]}"
fi

LOGIN="$(curl -s -c "$JAR" "$@" "$BASE/api/login/login.php" -d formInput=username --data-urlencode 'password=password!')"
[[ "$LOGIN" == *'"result":true'* ]] || { echo "Logging in failed: $LOGIN" >&2; exit 1; }
echo "Logged in"

ASSETS="$(curl -s -o /dev/null -w '%{http_code}' -b "$JAR" "$@" "$BASE/assets.php")"
[[ "$ASSETS" == 200 ]] || { echo "The assets page answered $ASSETS" >&2; exit 1; }
echo "AdamRMS at $BASE works"
