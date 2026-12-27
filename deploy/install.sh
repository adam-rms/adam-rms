#!/usr/bin/env bash
#
# AdamRMS installer for a Linux server (Ubuntu, Debian, and anything else Docker supports).
#
# Installs Docker if it is missing, then sets AdamRMS up with Docker Compose in /opt/adamrms: AdamRMS itself, a
# MySQL database, and (when you give it a domain) HTTPS with a certificate that renews itself.
# Run it again at any time to upgrade to the newest version. Your settings and data are kept.
#
#   curl -fsSL https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/install.sh -o install.sh
#   sudo bash install.sh
#
# Guide: https://open-source.adam-rms.com/docs/v1/hosting/install/script

set -euo pipefail

# Where this script is, worked out before changing folder. Empty when the script arrives through a pipe.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2> /dev/null && pwd || true)"

DOMAIN="${ADAMRMS_DOMAIN:-}"
URL="${ADAMRMS_URL:-}"
HTTP_PORT="${ADAMRMS_HTTP_PORT:-8080}"
INSTALL_DIR="${ADAMRMS_DIR:-/opt/adamrms}"
VERSION="${ADAMRMS_VERSION:-}"
REF="${ADAMRMS_REF:-main}"
BEHIND_PROXY="${ADAMRMS_BEHIND_PROXY:-false}"
ASSUME_YES="${ADAMRMS_YES:-false}"
INSTALL_DOCKER=true

usage() {
    cat <<USAGE
Usage: sudo bash install.sh [options]

  --domain NAME     Domain name AdamRMS will be served at, such as rms.example.com. Its DNS record must already
                    point at this server. AdamRMS is then served over HTTPS on ports 80 and 443.
                    Without a domain, AdamRMS is served over plain http on port 8080.
  --behind-proxy    You already run a reverse proxy that provides HTTPS for --domain. AdamRMS is then only
                    reachable from this server, on http://127.0.0.1:8080, for the proxy to pass requests to.
  --port PORT       Port for plain http (default 8080). Not used for HTTPS with --domain.
  --url URL         The exact address people will open AdamRMS at, if it is not what the options above imply.
  --dir PATH        Where to install (default /opt/adamrms).
  --version TAG     AdamRMS release to run, such as v1.208.0 (default: latest).
  --no-docker       Do not install Docker if it is missing; stop instead.
  -y, --yes         Do not ask any questions.
  -h, --help        Show this help.

Each option can also be given as an environment variable: ADAMRMS_DOMAIN, ADAMRMS_BEHIND_PROXY=true,
ADAMRMS_HTTP_PORT, ADAMRMS_URL, ADAMRMS_DIR, ADAMRMS_VERSION, ADAMRMS_YES=true.
USAGE
}

while [[ $# -gt 0 ]]; do
    case "$1" in
        --domain) DOMAIN="${2:?--domain needs a value}"; shift 2 ;;
        --behind-proxy) BEHIND_PROXY=true; shift ;;
        --port) HTTP_PORT="${2:?--port needs a value}"; shift 2 ;;
        --url) URL="${2:?--url needs a value}"; shift 2 ;;
        --dir) INSTALL_DIR="${2:?--dir needs a value}"; shift 2 ;;
        --version) VERSION="${2:?--version needs a value}"; shift 2 ;;
        --no-docker) INSTALL_DOCKER=false; shift ;;
        -y|--yes) ASSUME_YES=true; shift ;;
        -h|--help) usage; exit 0 ;;
        *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
    esac
done

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
note() { printf '    %s\n' "$*"; }
fail() { printf '\n\033[31mError:\033[0m %s\n' "$*" >&2; exit 1; }

# Questions are read from the terminal, so they still work when the script itself arrives through a pipe
can_ask() { [[ "$ASSUME_YES" != true ]] && [[ -r /dev/tty ]] && [[ -w /dev/tty ]]; }
ask() { # ask "Question" -> answer on stdout
    local answer=""
    printf '%s ' "$1" > /dev/tty
    read -r answer < /dev/tty || true
    printf '%s' "$answer"
}

random_password() {
    local password=""
    # tr closes the pipe early, which is not a failure worth stopping for
    password="$(set +o pipefail; LC_ALL=C tr -dc 'A-Za-z0-9' < /dev/urandom | head -c 40)"
    [[ ${#password} -eq 40 ]] || fail "Could not generate a random password."
    printf '%s' "$password"
}

# The address this server has on its network, as a best guess for where AdamRMS will be opened
server_address() {
    local address=""
    address="$(ip -4 route get 1.1.1.1 2> /dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -n 1 || true)"
    [[ -n "$address" ]] || address="$(hostname -I 2> /dev/null | awk '{print $1}' || true)"
    printf '%s' "${address:-localhost}"
}

# --- Checks ---------------------------------------------------------------------------------------------------------

[[ "$(uname -s)" == "Linux" ]] || fail "This installer is for Linux servers. On Windows or macOS, install Docker Desktop and follow https://open-source.adam-rms.com/docs/v1/hosting/install/docker-compose"
[[ $EUID -eq 0 ]] || fail "Run this as root, for example: sudo bash install.sh"
case "$(uname -m)" in
    x86_64|amd64|aarch64|arm64) ;;
    *) fail "AdamRMS is built for 64-bit Intel/AMD and 64-bit ARM processors. This machine is $(uname -m)." ;;
esac
[[ "$HTTP_PORT" =~ ^[0-9]+$ ]] || fail "--port must be a number."
DOMAIN="${DOMAIN#http://}"; DOMAIN="${DOMAIN#https://}"; DOMAIN="${DOMAIN%%/*}"

# --- Docker ---------------------------------------------------------------------------------------------------------

if ! command -v docker > /dev/null 2>&1; then
    [[ "$INSTALL_DOCKER" == true ]] || fail "Docker is not installed. Install it (https://docs.docker.com/engine/install/) and run this again."
    command -v curl > /dev/null 2>&1 || fail "curl is needed to install Docker. Install curl and run this again."
    say "Installing Docker"
    curl -fsSL https://get.docker.com | sh
fi
docker compose version > /dev/null 2>&1 || fail "Docker is installed, but its Compose plugin is not. Install the docker-compose-plugin package (https://docs.docker.com/compose/install/linux/) and run this again."
docker info > /dev/null 2>&1 || { systemctl enable --now docker > /dev/null 2>&1 || true; sleep 3; }
docker info > /dev/null 2>&1 || fail "Docker is installed but not running. Start it (systemctl start docker) and run this again."

# --- Files ----------------------------------------------------------------------------------------------------------

mkdir -p "$INSTALL_DIR"
cd "$INSTALL_DIR"

fetch() { # fetch NAME: from next to this script when run from a copy of the repository, otherwise from GitHub
    local name="$1"
    if [[ -n "$SCRIPT_DIR" && -f "$SCRIPT_DIR/docker-compose/$name" ]]; then
        cp "$SCRIPT_DIR/docker-compose/$name" "$name.new"
    else
        curl -fsSL "https://raw.githubusercontent.com/adam-rms/adam-rms/${REF}/deploy/docker-compose/${name}" -o "$name.new" \
            || fail "Could not download $name from GitHub."
    fi
    mv "$name.new" "$name"
}
say "Fetching the AdamRMS Docker Compose files into $INSTALL_DIR"
fetch docker-compose.yml
fetch backup.sh
fetch restore.sh
chmod +x backup.sh restore.sh

# --- Settings -------------------------------------------------------------------------------------------------------

if [[ -f .env ]]; then
    say "Found existing settings in $INSTALL_DIR/.env - keeping them and upgrading"
    if [[ -n "$VERSION" ]]; then
        if grep -q '^ADAMRMS_VERSION=' .env; then
            sed -i "s|^ADAMRMS_VERSION=.*|ADAMRMS_VERSION=${VERSION}|" .env
        else
            printf '\nADAMRMS_VERSION=%s\n' "$VERSION" >> .env
        fi
    fi
    RUNNING="$(docker compose ps --status running --services 2> /dev/null || true)"
    if grep -qx db <<< "$RUNNING"; then
        say "Backing up before the upgrade"
        ./backup.sh || fail "The backup failed, so nothing has been upgraded."
    fi
else
    if [[ -z "$DOMAIN" && -z "$URL" ]] && can_ask; then
        echo
        echo "AdamRMS should be served over HTTPS: passwords stay private, and scanning barcodes with a phone's"
        echo "camera only works over HTTPS. For that it needs a domain name (such as rms.example.com) whose DNS"
        echo "record already points at this server, and ports 80 and 443 open to the internet."
        DOMAIN="$(ask "Domain name (leave empty to use plain http on port ${HTTP_PORT} for now):")"
        DOMAIN="${DOMAIN#http://}"; DOMAIN="${DOMAIN#https://}"; DOMAIN="${DOMAIN%%/*}"
    fi

    PROFILE_LINE="# COMPOSE_PROFILES=https"
    BIND="127.0.0.1"
    if [[ -n "$DOMAIN" ]]; then
        [[ -n "$URL" ]] || URL="https://${DOMAIN}"
        [[ "$BEHIND_PROXY" == true ]] || PROFILE_LINE="COMPOSE_PROFILES=https"
    else
        BIND="0.0.0.0"
        if [[ -z "$URL" ]]; then
            OPEN_AT="http://$(server_address):${HTTP_PORT}"
            if can_ask; then
                echo
                echo "AdamRMS only works at one exact address. This server looks like it is at:"
                echo "    ${OPEN_AT}"
                URL="$(ask "Press Enter to use that, or type the address you will open AdamRMS at:")"
                [[ -n "$URL" ]] || URL="$OPEN_AT"
            fi
            # When nobody is there to ask, the address is left out: this server may be known by another address
            # (as cloud servers are), and AdamRMS asks for it the first time it is opened.
        fi
    fi
    URL="${URL%/}"
    [[ -z "$URL" || "$URL" =~ ^https?://[^[:space:]]+$ ]] || fail "The address must start with http:// or https:// (got: $URL)"
    URL_LINE="CONFIG_ROOTURL=${URL}"
    [[ -n "$URL" ]] || URL_LINE="# CONFIG_ROOTURL=http://192.0.2.10:${HTTP_PORT}"

    say "Writing settings to $INSTALL_DIR/.env"
    umask 077
    cat > .env <<SETTINGS
# AdamRMS settings, written by install.sh on $(date -u +%Y-%m-%d). Run "docker compose up -d" after changing them.
# Every option is described in https://open-source.adam-rms.com/docs/v1/hosting/install/docker-compose

# The exact address people open AdamRMS at, with no trailing slash. With a # in front, AdamRMS asks for it
# the first time it is opened.
${URL_LINE}

# The domain name, used for the HTTPS certificate
DOMAIN=${DOMAIN:-localhost}

# HTTPS with an automatic certificate is on when this line has no # in front
${PROFILE_LINE}

# Plain http: which addresses of this server it listens on (127.0.0.1 = this server only), and the port
HTTP_BIND=${BIND}
HTTP_PORT=${HTTP_PORT}

# The AdamRMS version to run: "latest", or a release such as v1.208.0
ADAMRMS_VERSION=${VERSION:-latest}

# Database passwords. Changing them here does not change them in the database.
DB_PASSWORD=$(random_password)
DB_ROOT_PASSWORD=$(random_password)
SETTINGS
    umask 022
fi

# --- Start ----------------------------------------------------------------------------------------------------------

if [[ "${ADAMRMS_SKIP_PULL:-false}" != true ]]; then # skipped by this repository's tests, which use an image built on the spot
    say "Downloading AdamRMS"
    docker compose pull --quiet
fi

say "Starting AdamRMS"
docker compose up -d --remove-orphans

say "Waiting for AdamRMS to be ready (the first start sets up the database, which takes a minute or two)"
STATUS=""
for _ in $(seq 1 120); do
    CONTAINER="$(docker compose ps -q adamrms 2> /dev/null || true)"
    [[ -z "$CONTAINER" ]] || STATUS="$(docker inspect -f '{{.State.Health.Status}}' "$CONTAINER" 2> /dev/null || true)"
    [[ "$STATUS" == "healthy" ]] && break
    if [[ -n "$CONTAINER" && "$(docker inspect -f '{{.State.Status}}' "$CONTAINER" 2> /dev/null)" == "restarting" ]]; then
        docker compose logs --tail 30 adamrms >&2 || true
        fail "AdamRMS keeps stopping. Its log is above. Once fixed, run this again."
    fi
    sleep 5
done
if [[ "$STATUS" != "healthy" ]]; then
    docker compose logs --tail 30 adamrms >&2 || true
    fail "AdamRMS did not become ready in 10 minutes. Its log is above; see also: cd $INSTALL_DIR && docker compose logs"
fi

URL="$(sed -n 's/^CONFIG_ROOTURL=//p' .env | head -n 1)"
if [[ -z "$URL" ]]; then
    PORT_IN_USE="$(sed -n 's/^HTTP_PORT=//p' .env | head -n 1)"
    URL="http://$(server_address):${PORT_IN_USE:-8080}"
fi
cat <<DONE

$(printf '\033[1;32mAdamRMS is running.\033[0m')

  Open:      ${URL}
  Log in:    username "username", password "password!"
             Change that password straight away - everyone who has read the documentation knows it.

  If AdamRMS first shows a short set-up form, check that the Root URL is the address in your browser's
  address bar, and press Save. The other suggested values are right.

  Installed in ${INSTALL_DIR}
    Settings   ${INSTALL_DIR}/.env
    Back up    cd ${INSTALL_DIR} && ./backup.sh
    Upgrade    run this installer again
    Logs       cd ${INSTALL_DIR} && docker compose logs -f adamrms

  Next steps (email, backups, sign-in options): https://open-source.adam-rms.com/docs/v1/hosting/after-install
DONE
if [[ "$URL" == http://* ]]; then
    cat <<DONE

  Note: this install uses plain http. Camera barcode scanning and Google/Microsoft sign-in need HTTPS.
  See https://open-source.adam-rms.com/docs/v1/hosting/install/https
DONE
fi
