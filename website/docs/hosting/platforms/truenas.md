---
sidebar_position: 12
title: TrueNAS
---

import RepoFile from "@site/src/components/RepoFile";
import composeFile from "@site/../deploy/truenas/docker-compose.yml?raw";

AdamRMS runs on TrueNAS as a custom app, installed from a Docker Compose file: AdamRMS, a MySQL database, and a small container that saves a copy of the database every night.

:::caution Not yet confirmed
The containers in this file are tested with Docker, but the maintainers have not installed it through the TrueNAS interface. If you use it, please [tell us how it went](https://github.com/adam-rms/adam-rms/discussions).
:::

## What you need

- TrueNAS Community Edition (SCALE) 24.10 or newer, which is when apps moved to Docker. TrueNAS CORE can't run it.
- A pool chosen for apps, under **Apps > Configuration > Choose Pool**
- A dataset or folder for the nightly database copies, such as `/mnt/tank/adamrms-backups`

## Install

1. Go to **Apps > Discover Apps**, open the three-dot menu at the top right and choose **Install via YAML**.
2. Give the app the name `adamrms`.
3. Paste the file below into the editor. Change `change-this-password` to a long random password, and `/mnt/tank/adamrms-backups` to your own dataset or folder.
4. Press **Save**.

<RepoFile path="deploy/truenas/docker-compose.yml" content={composeFile} />

This file is [`deploy/truenas/docker-compose.yml`](https://github.com/adam-rms/adam-rms/blob/main/deploy/truenas/docker-compose.yml) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/truenas/docker-compose.yml)).

The first start sets up the database, which takes a couple of minutes. Then open `http://` your TrueNAS server's address `:8089`.

AdamRMS first asks you to confirm its address: check the **Root URL** is the address in your browser's address bar, and press Save. Then log in with the username `username` and the password `password!`, change that password straight away, and carry on with [After installing](../after-install.md).

## HTTPS

To reach AdamRMS at an `https://` address, which camera barcode scanning needs, put a reverse proxy or tunnel in front of port 8089: see [HTTPS and reverse proxies](../install/https.md). Afterwards, [change the Root URL](../after-install.md#changing-the-address) to the new address.

## Where the data is

| What | Where |
|---|---|
| The database | The Docker volume `adamrms_db`, in the apps pool |
| Uploaded files | The Docker volume `adamrms_files`, in the apps pool |
| Nightly copies of the database, for 14 nights | The dataset or folder you chose |

Include that dataset in a replication or cloud sync task so that the copies leave the server. [Backups](../backups.md#nas-installs) explains how to restore one, and how to copy the uploaded files out of their volume.

## Upgrading

Custom apps don't show an update button. To pull the newest AdamRMS image, open the app, choose **Edit** and save it again, or from the TrueNAS shell run `docker pull ghcr.io/adam-rms/adam-rms:latest` and then stop and start the app. See [Upgrading](../upgrading.md).
