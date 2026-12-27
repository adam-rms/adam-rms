---
sidebar_position: 14
title: CasaOS and ZimaOS
---

import RepoFile from "@site/src/components/RepoFile";
import composeFile from "@site/../deploy/casaos/docker-compose.yml?raw";

On CasaOS and ZimaOS, AdamRMS installs as a custom app from a Docker Compose file, which also starts the MySQL database it needs.

:::caution Not yet confirmed
The containers in this file are the same as in the other guides, which are tested, but the maintainers have not installed it through the CasaOS interface. If you use it, please [tell us how it went](https://github.com/adam-rms/adam-rms/discussions).
:::

## Install

1. Open the **App Store**, and choose **Custom Install** at the top right.
2. Press the **Import** button at the top right of the window that opens, and choose **Docker Compose**.
3. Paste in the file below. Change both `change-this-password` values to the same long random password.
4. Press **Submit**, then **Install**.

<RepoFile path="deploy/casaos/docker-compose.yml" content={composeFile} />

This file is [`deploy/casaos/docker-compose.yml`](https://github.com/adam-rms/adam-rms/blob/main/deploy/casaos/docker-compose.yml) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/casaos/docker-compose.yml)).

The first start sets up the database, which takes a couple of minutes. Then open AdamRMS from its tile on the dashboard, or at `http://` your server's address `:8089`.

AdamRMS first asks you to confirm its address: check the **Root URL** is the address in your browser's address bar, and press Save. Then log in with the username `username` and the password `password!`, change that password straight away, and carry on with [After installing](../after-install.md).

## Where the data is

| What | Where |
|---|---|
| The database | `/DATA/AppData/adamrms/db` |
| Uploaded files | The Docker volume `adamrms_files` |

This file has no nightly database copy. Set one up with `mysqldump`, as [Backups](../backups.md#other-installs) describes.

## HTTPS and upgrading

To reach AdamRMS at an `https://` address, which camera barcode scanning needs, see [HTTPS and reverse proxies](../install/https.md). To upgrade, use the app's **Check then update** option in its menu, after taking a backup: see [Upgrading](../upgrading.md).
