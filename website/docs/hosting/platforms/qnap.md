---
sidebar_position: 11
title: QNAP
---

import RepoFile from "@site/src/components/RepoFile";
import composeFile from "@site/../deploy/qnap/docker-compose.yml?raw";

AdamRMS runs on a QNAP NAS as a **Container Station** application: AdamRMS, a MySQL database, and a small container that saves a copy of the database every night.

:::caution Not yet confirmed
The containers in this file are tested with Docker, but the maintainers have not installed it through Container Station on a QNAP. If you use it, please [tell us how it went](https://github.com/adam-rms/adam-rms/discussions).
:::

## What you need

- A QNAP NAS with an Intel, AMD or 64-bit ARM processor and at least 2GB of memory (4GB is more comfortable)
- **Container Station** 3, from the App Center

## Install

1. Open **Container Station** and go to **Applications > Create**.
2. Give the application the name `adamrms`.
3. Paste the file below into the editor, and change `change-this-password` in it to a long random password.
4. Press **Validate**, then **Create**.

<RepoFile path="deploy/qnap/docker-compose.yml" content={composeFile} />

This file is [`deploy/qnap/docker-compose.yml`](https://github.com/adam-rms/adam-rms/blob/main/deploy/qnap/docker-compose.yml) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/qnap/docker-compose.yml)).

Container Station downloads the images and starts three containers. The first start sets up the database, which takes a couple of minutes. Then open `http://` your NAS's address `:8089`.

AdamRMS first asks you to confirm its address: check the **Root URL** is the address in your browser's address bar, and press Save. Then log in with the username `username` and the password `password!`, change that password straight away, and carry on with [After installing](../after-install.md).

Port 8089 is used because QTS itself is on 8080. If something else on your NAS uses 8089, change the first number in `"8089:80"`.

## HTTPS

To reach AdamRMS at an `https://` address, which camera barcode scanning needs, use the NAS's built-in reverse proxy and certificate, or a tunnel: see [HTTPS and reverse proxies](../install/https.md#a-nass-built-in-reverse-proxy). Afterwards, [change the Root URL](../after-install.md#changing-the-address) to the new address.

## Where the data is

| What | Where |
|---|---|
| The database | The Docker volume `adamrms_db` |
| Uploaded files | The Docker volume `adamrms_files` |
| Nightly copies of the database, for 14 nights | The `Container` shared folder, under `adamrms/backups` |

Add `Container/adamrms/backups` to a **Hybrid Backup Sync** job so that the copies leave the NAS. [Backups](../backups.md#nas-installs) explains how to restore one, and how to copy the uploaded files out of their volume.

## Upgrading

In **Container Station**, open the `adamrms` application and choose **Recreate**, with the option to pull the newest images turned on. See [Upgrading](../upgrading.md).
