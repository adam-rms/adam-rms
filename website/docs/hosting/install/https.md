---
sidebar_position: 3
title: HTTPS and reverse proxies
---

AdamRMS itself speaks plain `http`, on port 80 inside its container. Something in front of it provides HTTPS. This page covers the choices, and what that something needs to do.

:::info Why HTTPS matters
As well as keeping passwords private, some features only work over HTTPS. Browsers refuse to give a page the camera over plain `http`, so **camera barcode scanning needs HTTPS** (USB and Bluetooth barcode scanners work either way). Google and Microsoft only allow their sign-in to return to an `https` address.
:::

## The built-in option

The [install script](./script.md) and the [Docker Compose files](./docker-compose.md) include the Caddy web server, which obtains a certificate from Let's Encrypt and renews it for you. It needs a domain name whose DNS record points at the server, and ports 80 and 443 open to the internet. If that describes your server, use it and skip the rest of this page.

To turn it on for an install that started without it, set these in `.env` and run `docker compose up -d`:

```bash
CONFIG_ROOTURL=https://rms.example.com
DOMAIN=rms.example.com
COMPOSE_PROFILES=https
```

Then check the **Root URL** on the Configuration page inside AdamRMS matches. See [changing the address](../after-install.md#changing-the-address).

## Using your own reverse proxy

If you already run a reverse proxy (nginx, Traefik, Nginx Proxy Manager, a NAS's built-in one), point it at AdamRMS's plain `http` port. With the Docker Compose files that is `http://127.0.0.1:8080`, with the `COMPOSE_PROFILES=https` line removed from `.env` so that Caddy doesn't start. With the install script, use `--behind-proxy`.

Whatever the proxy, it should:

- serve the site over HTTPS, and redirect `http` to `https`
- allow uploads of up to 64MB, which is the limit in the AdamRMS image
- set the `X-Forwarded-For` header itself, rather than pass on whatever the visitor sent. AdamRMS records the first address in it as the user's IP address, and ties each login to it

And AdamRMS's **Root URL** must be the `https://` address people use.

For nginx, that is:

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

For Traefik, add labels to the `adamrms` service in place of its `ports`:

```yaml
    labels:
      - traefik.enable=true
      - traefik.http.routers.adamrms.rule=Host(`rms.example.com`)
      - traefik.http.routers.adamrms.entrypoints=websecure
      - traefik.http.routers.adamrms.tls.certresolver=letsencrypt
      - traefik.http.services.adamrms.loadbalancer.server.port=80
```

In Nginx Proxy Manager, add a Proxy Host for your domain that forwards to the server's address and AdamRMS's port over `http`, request a certificate on its SSL tab, and turn on **Force SSL**.

## Servers that aren't on the internet

A server that is only reachable on your own network still needs HTTPS for camera scanning, and Let's Encrypt can't reach it to check the domain. There are three ways round that:

- **A tunnel.** [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) and [Tailscale](https://tailscale.com/kb/1153/enabling-https) both give a private server an HTTPS address without opening any ports. Point the tunnel at AdamRMS's plain `http` port. The [advanced Docker Compose example](../advanced-docker-compose.md) includes a Cloudflare tunnel.
- **A certificate issued through DNS.** Caddy, Traefik and certbot can all prove you own a domain by adding a DNS record, rather than by being reached from the internet. This works with most DNS providers.
- **Your NAS's own certificate.** Synology and QNAP can both obtain a certificate for their own dynamic DNS name, and have a reverse proxy built in. See the guide for your NAS.

## A NAS's built-in reverse proxy

- **Synology**: Control Panel > Login Portal > Advanced > Reverse Proxy. Create a rule with source `https`, your hostname and port 443, and destination `http`, `localhost` and port 8089.
- **QNAP**: the Reverse Proxy settings in Control Panel (under Network & File Services > Network Access on current versions of QTS), with the same source and destination.

Then set AdamRMS's **Root URL** to the `https://` address.
