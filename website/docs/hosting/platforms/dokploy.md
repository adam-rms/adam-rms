---
sidebar_position: 22
title: Dokploy
---

import RepoFile from "@site/src/components/RepoFile";
import composeFile from "@site/../deploy/dokploy/docker-compose.yml?raw";
import templateFile from "@site/../deploy/dokploy/template.toml?raw";

On [Dokploy](https://dokploy.com), AdamRMS is a Compose service: AdamRMS and a MySQL database, with Dokploy's Traefik proxy providing the domain and HTTPS.

:::caution Not yet confirmed
The containers in this file are tested with Docker, but the maintainers have not deployed it on Dokploy. If you use it, please [tell us how it went](https://github.com/adam-rms/adam-rms/discussions).
:::

## Install

1. In Dokploy, open your project and choose **Create Service > Compose**. Call it `adamrms`.
2. On the service's **General** tab, choose **Raw** as the provider, paste in the file below, and save.

   <RepoFile path="deploy/dokploy/docker-compose.yml" content={composeFile} />

   This file is [`deploy/dokploy/docker-compose.yml`](https://github.com/adam-rms/adam-rms/blob/main/deploy/dokploy/docker-compose.yml) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/dokploy/docker-compose.yml)).

3. On the **Environment** tab, add these, with your own domain and two long random passwords:

   ```bash
   ADAMRMS_URL=https://rms.example.com
   DB_PASSWORD=...
   DB_ROOT_PASSWORD=...
   ```

4. On the **Domains** tab, add your domain, for the service `adamrms` and port `80`, with HTTPS turned on and Let's Encrypt as the certificate provider. Its DNS record must point at your Dokploy server.
5. Press **Deploy**.

The first start sets up the database, which takes a couple of minutes. Then open the domain, log in with the username `username` and the password `password!`, change that password straight away, and carry on with [After installing](../after-install.md).

`ADAMRMS_URL` must be exactly the address of the domain you added, including `https://`. If you change the domain, change it to match and redeploy.

## As a Dokploy template

The same Compose file, with this `template.toml` beside it, is a Dokploy template that generates the domain and passwords:

<RepoFile path="deploy/dokploy/template.toml" language="toml" content={templateFile} />

This file is [`deploy/dokploy/template.toml`](https://github.com/adam-rms/adam-rms/blob/main/deploy/dokploy/template.toml) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/dokploy/template.toml)).

It is laid out as [Dokploy's template repository](https://github.com/Dokploy/templates) expects, ready to be proposed there so that AdamRMS appears in Dokploy's own template list.

## Backups and upgrading

The database is in the `adamrms-mysql` volume and the uploaded files in `adamrms-files`. Back them up as [Backups](../backups.md#other-installs) describes. To upgrade, take a backup and press **Deploy** again, which pulls the newest image. See [Upgrading](../upgrading.md).
