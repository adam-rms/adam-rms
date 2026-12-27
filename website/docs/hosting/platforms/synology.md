---
sidebar_position: 10
title: Synology
---

import RepoFile from "@site/src/components/RepoFile";
import composeFile from "@site/../deploy/synology/docker-compose.yml?raw";

AdamRMS runs on a Synology NAS as a **Container Manager** project: AdamRMS, a MySQL database, and a small container that saves a copy of the database every night.

Uploaded files and the database copies are kept in two ordinary folders next to the project file, `files` and `backups`, so they are included when you back the folder up with Hyper Backup.

## What you need

- A Synology NAS with an Intel, AMD or 64-bit ARM processor and at least 2GB of memory, running DSM 7.2 or newer
- The **Container Manager** package, from Package Center

## Install

1. In **File Station**, open the `docker` shared folder (Container Manager creates it) and make a folder in it called `adamrms`. Inside that, make two empty folders called `files` and `backups`.
2. Save the file below as `docker-compose.yml`, and change `change-this-password` in it to a long random password.
3. Upload `docker-compose.yml` to the `adamrms` folder.
4. In **Container Manager**, go to **Project > Create**. Call the project `adamrms`, choose the `adamrms` folder as its path, and choose **Use existing docker-compose.yml**.
5. Carry on through the wizard, leaving the web portal settings off, and press **Done**. The project builds and starts.

<RepoFile path="deploy/synology/docker-compose.yml" content={composeFile} />

This file is [`deploy/synology/docker-compose.yml`](https://github.com/adam-rms/adam-rms/blob/main/deploy/synology/docker-compose.yml) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/synology/docker-compose.yml)).

The first start sets up the database, which takes a couple of minutes. Then open `http://` your NAS's address `:8089`.

AdamRMS first asks you to confirm its address: check the **Root URL** is the address in your browser's address bar, and press Save. Then log in with the username `username` and the password `password!`, change that password straight away, and carry on with [After installing](../after-install.md).

## HTTPS

To reach AdamRMS at an `https://` address, which camera barcode scanning needs, use DSM's built-in reverse proxy with a certificate from **Control Panel > Security > Certificate**: see [HTTPS and reverse proxies](../install/https.md#a-nass-built-in-reverse-proxy). Afterwards, [change the Root URL](../after-install.md#changing-the-address) to the new address.

## Backups

The `backups` folder holds a copy of the database from each of the last 14 nights, and the `files` folder holds every uploaded file. Add the `docker/adamrms` folder to a **Hyper Backup** task so that both leave the NAS. [Backups](../backups.md#nas-installs) explains how to restore one.

## Upgrading

Take note of the newest file in `backups`, then in **Container Manager** go to **Image**, select `ghcr.io/adam-rms/adam-rms` and choose **Update**. Then, under **Project**, select `adamrms` and choose **Action > Build**, which recreates the containers from the new image. See [Upgrading](../upgrading.md).

## Already installed from an earlier version of this guide?

Keep the `docker-compose.yml` you have. It uses a different database user and password from the file above, and the database you already have was created with them, so swapping the files would lock AdamRMS out of its database.

The earlier file included **Watchtower**, which upgraded AdamRMS by itself. We [no longer suggest that](../upgrading.md#automatic-upgrades): consider removing the `adamrms_watchtower` service, and upgrading when you choose to.

### Moving from MinIO

The earliest versions of this guide stored files in MinIO. To move them into the `files` folder:

1. Create the `files` folder, and add it to the `adamrms` service (`./files:/var/www/html/storage`), but keep MinIO and the `CONFIG_AWS_S3_*` settings for now. Make sure `CONFIG_AWS_S3_SERVER_ENDPOINT` uses MinIO's S3 API port, `http://adamrms_minio:9000`: earlier versions of this guide gave port 9001, which is MinIO's web console.
2. Copy the files across:

   ```sh
   docker exec -it adamrms php bin/file-storage.php migrate --to=Local
   ```

3. Set `CONFIG_FILES_STORAGE_DRIVER=Local`, which stores new uploads in the folder, and remove MinIO once you are happy everything is there.

See [moving files between drivers](../s3-storage.md#moving-files-between-drivers) for more.
