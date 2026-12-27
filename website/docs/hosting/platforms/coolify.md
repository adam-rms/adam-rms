---
sidebar_position: 21
title: Coolify
---

import RepoFile from "@site/src/components/RepoFile";
import composeFile from "@site/../deploy/coolify/docker-compose.yml?raw";

On [Coolify](https://coolify.io), AdamRMS is a Docker Compose service. The file below uses Coolify's generated values, so Coolify gives AdamRMS a domain with HTTPS, tells AdamRMS what that domain is, and makes up the database passwords.

:::caution Not yet confirmed
The containers in this file are tested with Docker, with stand-in values where Coolify fills its own in, but the maintainers have not deployed it on Coolify. If you use it, please [tell us how it went](https://github.com/adam-rms/adam-rms/discussions).
:::

## Install

1. In Coolify, open your project and environment, and press **New**.
2. Choose **Docker Compose Empty**.
3. Paste in the file below, and save.
4. On the service's page, check the domain Coolify has given the `adamrms` service, and change it to your own if you want to. Its DNS record must point at your Coolify server.
5. Press **Deploy**.

<RepoFile path="deploy/coolify/docker-compose.yml" content={composeFile} />

This file is [`deploy/coolify/docker-compose.yml`](https://github.com/adam-rms/adam-rms/blob/main/deploy/coolify/docker-compose.yml) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/coolify/docker-compose.yml)).

The first start sets up the database, which takes a couple of minutes. Then open the domain, log in with the username `username` and the password `password!`, change that password straight away, and carry on with [After installing](../after-install.md).

## Changing the domain

AdamRMS is told its address through `CONFIG_ROOTURL`, which the file takes from the domain in Coolify (`SERVICE_URL_ADAMRMS`). After changing the domain, redeploy the service so that AdamRMS is given the new one. If the pages load without styling afterwards, the two don't match: set `CONFIG_ROOTURL` yourself in the service's environment variables. This file needs a current version of Coolify 4, in which `SERVICE_URL_` values include `https://`.

## Backups and upgrading

Coolify can back up the database on a schedule: open the `mysql` service and set up **Backups**. The uploaded files are in the `adamrms-files` volume. See [Backups](../backups.md#other-installs).

To upgrade, take a backup and press **Redeploy**, which pulls the newest image. See [Upgrading](../upgrading.md).
