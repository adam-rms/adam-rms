---
sidebar_position: 3.5
title: Docker Compose with HTTPS
---

This is a Docker Compose configuration for running AdamRMS in production on a single server: AdamRMS, a MySQL database, and the [Caddy](https://caddyserver.com) web server in front of them, which obtains and renews a free HTTPS certificate from Let's Encrypt for you.

:::info Why HTTPS matters
As well as keeping passwords private, some features only work over HTTPS: browsers refuse to give a page access to the camera over plain `http`, so **camera barcode scanning needs HTTPS** (USB and Bluetooth barcode scanners work either way), and Google and Microsoft only allow their sign-in to return to an `https` address.
:::

## What you need

- A server with Docker, reachable from the internet on ports 80 and 443
- A domain name (e.g. `rms.example.com`) with a DNS record pointing at the server

## Files

Place these three files in the same directory, then run `docker compose up -d`.

### `docker-compose.yml`

```yaml
services:
  db:
    image: mysql:8.0
    restart: unless-stopped
    environment:
      - MYSQL_DATABASE=adamrms
      - MYSQL_USER=adamrms
      - MYSQL_PASSWORD=${DB_PASSWORD}
      - MYSQL_ROOT_PASSWORD=${DB_ROOT_PASSWORD}
    volumes:
      - db_data:/var/lib/mysql
    healthcheck:
      test: ["CMD-SHELL", "mysqladmin ping -h localhost -u root -p$$MYSQL_ROOT_PASSWORD"]
      interval: 10s
      timeout: 5s
      retries: 12
  adamrms:
    image: ghcr.io/adam-rms/adam-rms:latest
    restart: unless-stopped
    depends_on:
      db:
        condition: service_healthy
    environment:
      - CONFIG_ROOTURL=https://${DOMAIN}
      - DB_HOSTNAME=db
      - DB_DATABASE=adamrms
      - DB_USERNAME=adamrms
      - DB_PASSWORD=${DB_PASSWORD}
      - DB_PORT=3306
      # Keep uploaded files in the adamrms_files volume (see File & Image Storage)
      - CONFIG_FILES_ENABLED=Enabled
      - CONFIG_FILES_STORAGE_DRIVER=Local
    volumes:
      - adamrms_files:/var/www/html/storage
  caddy:
    image: caddy:2
    restart: unless-stopped
    depends_on:
      - adamrms
    environment:
      - DOMAIN=${DOMAIN}
    ports:
      - 80:80
      - 443:443
      - 443:443/udp
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
      - caddy_config:/config
volumes:
  db_data: {}
  adamrms_files: {}
  caddy_data: {}
  caddy_config: {}
```

Neither the database nor AdamRMS itself publishes a port: only Caddy is reachable from outside, and it passes requests on to AdamRMS over Docker's internal network.

### `Caddyfile`

```
{$DOMAIN} {
	encode gzip
	request_body {
		max_size 64MB
	}
	reverse_proxy adamrms:80
}
```

### `.env`

```bash
# The domain name AdamRMS will be served at, without https://
DOMAIN=rms.example.com

# Passwords for the database - make up two long random ones
DB_PASSWORD=CHANGE-ME
DB_ROOT_PASSWORD=CHANGE-ME-TOO
```

## Logging in

Open `https://rms.example.com` (your own domain) and log in with the username `username` and the password `password!`, then change the password straight away.

The **Root URL** setting comes from `CONFIG_ROOTURL` above, so it is locked on the configuration page: change it in `.env` and run `docker compose up -d`. Every link, script and redirect AdamRMS produces starts with it. It must be the exact address people use, including `https://`. If the pages load without styling, or logging in sends you somewhere unexpected, this is the first thing to check - see the [Configuration Reference](./configuration-reference#general).

## Using your own reverse proxy

If you already run a reverse proxy (nginx, Traefik, a NAS's built-in one, Cloudflare Tunnel), leave out the `caddy` service and the two `caddy_` volumes, and give the `adamrms` service a port that only this machine can reach:

```yaml
    ports:
      - 127.0.0.1:8080:80
```

Then point the proxy at `http://127.0.0.1:8080`. It should serve the site over HTTPS, redirect `http` to `https`, and allow uploads of up to 64MB (the limit in the AdamRMS image). For nginx, that is:

```nginx
server {
    listen 443 ssl;
    server_name rms.example.com;

    ssl_certificate     /etc/letsencrypt/live/rms.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/rms.example.com/privkey.pem;

    client_max_body_size 64m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 600s;
    }
}

server {
    listen 80;
    server_name rms.example.com;
    return 301 https://$host$request_uri;
}
```

AdamRMS records the first address in `X-Forwarded-For` as the user's IP address, and ties each login to it, so the proxy should set that header itself (as above) rather than pass on whatever the visitor sent.

### Servers that aren't on the internet

A server that is only reachable on your own network still needs HTTPS for camera scanning. Let's Encrypt can't reach it to check the domain, so either use a certificate issued through a DNS challenge (Caddy, Traefik and certbot all support this for most DNS providers), or reach the server through a service that provides HTTPS for private networks, such as Tailscale or Cloudflare Tunnel.

## Running it

- **Logs**: `docker compose logs -f adamrms` shows the start-up messages, each request, and any PHP errors. Errors are never shown to visitors.
- **Health**: the image has a health check, so `docker compose ps` shows the `adamrms` container as `healthy` once it is answering requests and can reach the database.
- **Start-up**: the container waits up to 60 seconds for the database (set `DB_WAIT_SECONDS` to change this), then applies any database migrations. If the database can't be reached or a migration fails, the container stops with the reason in its log, rather than serving a half-upgraded site.
- **Backups**: back up the database (for example `docker compose exec db sh -c 'mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" adamrms' > backup.sql`) and the `adamrms_files` volume. Take a backup before every upgrade, as migrations change the database.
- **Upgrades**: `docker compose pull && docker compose up -d`. To choose when you move between versions, replace `latest` with a [release number](https://github.com/adam-rms/adam-rms/releases).
