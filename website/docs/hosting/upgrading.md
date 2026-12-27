---
sidebar_position: 4.2
title: Upgrading
---

Each [release](https://github.com/adam-rms/adam-rms/releases) of AdamRMS is a new Docker image. Upgrading means starting the new image: when it starts, it applies any changes the new version needs to the database by itself, then starts serving.

:::warning Back up first
Database changes can't be undone by going back to the older image. [Take a backup](./backups.md) before every upgrade, so that you can restore it if something goes wrong.
:::

## How to upgrade

| Install | To upgrade |
|---|---|
| [Install script](./install/script.md) | Run the script again: `sudo bash install.sh`. It takes a backup first. |
| [Docker Compose](./install/docker-compose.md) | `./backup.sh`, then `docker compose pull && docker compose up -d` |
| A NAS, or Portainer | In its own interface, pull the newest `ghcr.io/adam-rms/adam-rms` image and recreate the `adamrms` container. Its [guide](./intro.md#choose-how-to-install) says where. |
| Coolify, Dokploy, CapRover, Render, Railway | Redeploy the service |
| Kubernetes | `helm upgrade` with a new `image.tag` |

The first start after an upgrade can take a minute or two longer than usual, while the database is changed. If a change fails, the container stops with the reason in its log, rather than serving a half-upgraded site. Restore your backup, and [report it](https://github.com/adam-rms/adam-rms/issues).

## Choosing when to upgrade

The installers use the image tag `latest`, which is always the newest release. That is the simplest thing to live with, but it means the version changes whenever the image is next pulled.

To decide for yourself, pin a release. Each release has its own tag, such as `ghcr.io/adam-rms/adam-rms:v1.208.0`:

- With the install script or Docker Compose, set `ADAMRMS_VERSION=v1.208.0` in `.env`.
- Elsewhere, replace `latest` with the release in the image name.

To upgrade, change the tag to a newer release and start the containers again. Releases are listed, with what changed in each, on [GitHub](https://github.com/adam-rms/adam-rms/releases), where you can also subscribe to be told about new ones (**Watch > Custom > Releases**).

## Automatic upgrades

Tools such as Watchtower can pull new images and restart containers for you. Earlier versions of these guides included one. We no longer suggest it for AdamRMS: an upgrade changes the database, and an automatic one happens without a backup and at a time you didn't choose. If you do use one, make sure a nightly [backup](./backups.md) is in place first.

## Upgrading the database server

The installers use MySQL 8.4, and minor updates to it arrive when its image is pulled.

Installs made from earlier versions of these guides use MySQL 8.0, and can stay on it: AdamRMS works with both. Moving an existing database from one major version of MySQL to another is a job for [MySQL's own upgrade guide](https://dev.mysql.com/doc/refman/8.4/en/upgrading.html), as it depends on how the database was set up. Take a backup first, because MySQL can't go back down a version.
