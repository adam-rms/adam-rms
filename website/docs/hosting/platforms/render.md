---
sidebar_position: 30
title: Render
---

import RepoFile from "@site/src/components/RepoFile";
import blueprint from "@site/../deploy/render/render.yaml?raw";

On [Render](https://render.com), AdamRMS is a **Blueprint** of two services: AdamRMS as a web service, and MySQL as a private service with a disk. Render provides the address and HTTPS.

:::caution Not yet confirmed
This Blueprint follows Render's Blueprint format, but the maintainers have not deployed it on Render. If you use it, please [tell us how it went](https://github.com/adam-rms/adam-rms/discussions).
:::

Both services need a paid instance type: Render's free web services have no private network to reach the database over, and a disk needs a paid service.

## Uploaded files

The Blueprint keeps uploaded files in S3-compatible storage (AWS S3, Cloudflare R2, Backblaze B2 and so on) rather than on a Render disk. Create a bucket and an access key for it first: [File & Image Storage](../s3-storage.md) explains what AdamRMS needs. To start without file uploads, leave the four storage values empty when Render asks for them, and add them later.

## Install

1. Create a repository of your own on GitHub or GitLab holding just the file below, at its top level, called `render.yaml`.
2. In Render, choose **New > Blueprint**, and connect that repository.
3. Fill in the storage values Render asks for, and press **Apply**.

<RepoFile path="deploy/render/render.yaml" title="render.yaml" content={blueprint} />

This file is [`deploy/render/render.yaml`](https://github.com/adam-rms/adam-rms/blob/main/deploy/render/render.yaml) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/render/render.yaml)).

The first start sets up the database, which takes a few minutes. Then open the `adamrms` service's `onrender.com` address, log in with the username `username` and the password `password!`, change that password straight away, and carry on with [After installing](../after-install.md).

## Using your own domain

Add the domain to the `adamrms` service under **Settings > Custom Domains**. Then add an environment variable `CONFIG_ROOTURL` to the service, set to the `https://` address of that domain. Until that variable is set, AdamRMS uses the `onrender.com` address.

## Backups and upgrading

Render takes daily snapshots of the database's disk. For a backup you can take elsewhere, use `mysqldump` from the `adamrms-db` service's shell, as [Backups](../backups.md#other-installs) describes.

To upgrade, take a backup, then choose **Manual Deploy > Deploy latest reference** on the `adamrms` service, which pulls the newest image. See [Upgrading](../upgrading.md).
