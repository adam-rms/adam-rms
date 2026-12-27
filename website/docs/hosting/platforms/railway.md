---
sidebar_position: 31
title: Railway
---

On [Railway](https://railway.com), AdamRMS is a project with two services: Railway's own MySQL database, and the AdamRMS Docker image. Railway has no file to deploy from for this, so the services are set up in its dashboard.

:::caution Not yet confirmed
These steps follow Railway's documentation, but the maintainers have not deployed AdamRMS on Railway. If you use them, please [tell us how it went](https://github.com/adam-rms/adam-rms/discussions).
:::

## Install

1. Create a **New Project**, and choose **Deploy MySQL**.
2. In the project, press **Create > Docker Image**, and enter `ghcr.io/adam-rms/adam-rms:latest`.
3. Open the new service's **Variables** tab, switch to the **Raw Editor**, and paste in:

   ```bash
   DB_HOSTNAME=${{MySQL.MYSQLHOST}}
   DB_PORT=${{MySQL.MYSQLPORT}}
   DB_DATABASE=${{MySQL.MYSQLDATABASE}}
   DB_USERNAME=${{MySQL.MYSQLUSER}}
   DB_PASSWORD=${{MySQL.MYSQLPASSWORD}}
   DB_WAIT_SECONDS=300
   CONFIG_ROOTURL=https://${{RAILWAY_PUBLIC_DOMAIN}}
   ```

   `MySQL` is the name of the database service: change it in each line if yours is called something else.

4. On the service's **Settings** tab, under **Networking**, press **Generate Domain**, and enter `80` as the port.
5. Press **Deploy**.

The first start sets up the database, which takes a few minutes. Then open the domain, log in with the username `username` and the password `password!`, change that password straight away, and carry on with [After installing](../after-install.md).

## Uploaded files

Keep uploaded files in S3-compatible storage rather than on a Railway volume. Create a bucket (Railway's own storage buckets, or AWS S3, Cloudflare R2, Backblaze B2 and so on), and set it up on the **Configuration** page inside AdamRMS, as [File & Image Storage](../s3-storage.md) describes.

## Using your own domain

Add the domain under **Settings > Networking > Custom Domain**, with port `80`, then change `CONFIG_ROOTURL` to the `https://` address of that domain.

## Backups and upgrading

Turn on backups for the MySQL service's volume, on its **Backups** tab. To upgrade, take a backup and redeploy the AdamRMS service, which pulls the newest image. See [Upgrading](../upgrading.md).
