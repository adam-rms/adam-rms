---
sidebar_position: 2
title: Docker Compose
---

import RepoFile from "@site/src/components/RepoFile";
import composeFile from "@site/../deploy/docker-compose/docker-compose.yml?raw";
import envExample from "@site/../deploy/docker-compose/.env.example?raw";

This is the standard way to run AdamRMS on a machine that has Docker: one `docker-compose.yml` file that starts AdamRMS, a MySQL database and, if you want it, the [Caddy](https://caddyserver.com) web server to provide HTTPS. Use it to try AdamRMS out on your own computer, or to run it in production on a server.

On a Linux server, the [install script](./script.md) does everything on this page for you.

## What you need

- [Docker](https://docs.docker.com/engine/install/) with the Compose plugin, version 2.24 or newer. Docker Desktop on Windows and macOS includes it.
- For HTTPS: a domain name with a DNS record pointing at the server, and ports 80 and 443 open to the internet.

## Files

Make a folder for AdamRMS, and put two files in it.

### `docker-compose.yml`

<RepoFile path="deploy/docker-compose/docker-compose.yml" content={composeFile} />

This file is [`deploy/docker-compose/docker-compose.yml`](https://github.com/adam-rms/adam-rms/blob/main/deploy/docker-compose/docker-compose.yml) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/docker-compose/docker-compose.yml)).

### `.env`

Start from this example, and fill in the address and two passwords:

<RepoFile path="deploy/docker-compose/.env.example" language="bash" title=".env" content={envExample} />

This file is [`deploy/docker-compose/.env.example`](https://github.com/adam-rms/adam-rms/blob/main/deploy/docker-compose/.env.example) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/docker-compose/.env.example)).

Or fetch both from a terminal:

```sh
mkdir adamrms && cd adamrms
curl -fsSLO https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/docker-compose/docker-compose.yml
curl -fsSL https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/docker-compose/.env.example -o .env
```

## Trying it out on your own computer

Set these in `.env`, and put a `#` in front of the `COMPOSE_PROFILES=https` line:

```bash
CONFIG_ROOTURL=http://localhost:8080
DB_PASSWORD=any-password
DB_ROOT_PASSWORD=another-password
```

Then start it:

```sh
docker compose up -d
```

The first start downloads the images and sets up the database, which takes a couple of minutes. `docker compose ps` shows the `adamrms` container as `healthy` when it is ready. Open [http://localhost:8080](http://localhost:8080) and log in with the username `username` and the password `password!`.

## Running it in production

Set these in `.env`, with your own domain and two long random passwords:

```bash
CONFIG_ROOTURL=https://rms.example.com
DOMAIN=rms.example.com
COMPOSE_PROFILES=https
DB_PASSWORD=...
DB_ROOT_PASSWORD=...
```

Then start it with `docker compose up -d`. Caddy obtains a certificate from Let's Encrypt the first time it starts, and renews it by itself from then on. Open `https://` your domain, log in with the username `username` and the password `password!`, change that password straight away, and carry on with [After installing](../after-install.md).

Only Caddy is reachable from outside. The database publishes no port at all, and AdamRMS itself publishes one that only the server can reach.

If you already run a reverse proxy, or the server isn't reachable from the internet, see [HTTPS and reverse proxies](./https.md).

## Settings

| Setting in `.env` | What it does |
|---|---|
| `CONFIG_ROOTURL` | The exact address people open AdamRMS at, with no trailing slash. Every link, script and redirect AdamRMS produces starts with it, so if pages load without styling or logging in sends you somewhere unexpected, check this first. If you leave it out, the first person to open AdamRMS is asked for it in a set-up form that anyone can submit, so always set it on an install others can reach. |
| `DOMAIN` | The domain name Caddy obtains a certificate for. |
| `COMPOSE_PROFILES=https` | Starts Caddy. Without this line there is no HTTPS, and AdamRMS is on plain `http` only. |
| `DB_PASSWORD`, `DB_ROOT_PASSWORD` | Passwords the database is created with. Changing them here later does not change them in the database. |
| `HTTP_BIND`, `HTTP_PORT` | Where the plain `http` port listens. The default, `127.0.0.1` and `8080`, can only be reached from the server itself. Set `HTTP_BIND=0.0.0.0` to reach it from other machines. |
| `ADAMRMS_VERSION` | The [release](https://github.com/adam-rms/adam-rms/releases) to run, such as `v1.208.0`. The default is `latest`. See [Upgrading](../upgrading.md). |

Email, file storage, sign-in options and everything else are set on the **Configuration** page inside AdamRMS. Any of them can instead be given as an environment variable, named `CONFIG_` followed by the setting's key, in a file called `adamrms.env` next to `docker-compose.yml`, one `NAME=value` per line. A setting given this way always wins, and is locked on the Configuration page. The [Configuration Reference](../configuration-reference.md) lists every setting and its variable.

## Day to day

| To | Run |
|---|---|
| See what is running | `docker compose ps` |
| Read the log | `docker compose logs -f adamrms` |
| Stop, and start again | `docker compose stop`, then `docker compose up -d` |
| Back up | [`./backup.sh`](../backups.md) |
| Upgrade | `docker compose pull && docker compose up -d` ([more](../upgrading.md)) |

PHP errors go to the log and are never shown to visitors. When AdamRMS starts it waits up to 60 seconds for the database (set `DB_WAIT_SECONDS` to change this), then applies any database changes the new version needs. If the database can't be reached or a change fails, the container stops with the reason in its log, rather than serving a half-upgraded site.

For a larger setup, with a Cloudflare tunnel, monitoring and off-site database backups, see the [advanced example](../advanced-docker-compose.md).
