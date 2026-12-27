---
sidebar_position: 23
title: CapRover
---

import RepoFile from "@site/src/components/RepoFile";
import template from "@site/../deploy/caprover/adamrms.yml?raw";

On [CapRover](https://caprover.com), AdamRMS installs as a one-click app: AdamRMS and a MySQL database, with generated database passwords.

:::caution Not yet confirmed
This template follows CapRover's one-click app format, but the maintainers have not installed it on CapRover. If you use it, please [tell us how it went](https://github.com/adam-rms/adam-rms/discussions).
:::

## Install

1. In CapRover, go to **Apps > One-Click Apps/Databases**.
2. Scroll to the very bottom of the list and choose `>> TEMPLATE <<`.
3. Paste in the file below, and press **Next**.
4. Choose an app name, such as `adamrms`.
5. For **Address of AdamRMS**, enter `https://`, then the app name, a dot, and your CapRover root domain: for example `https://adamrms.apps.example.com`. Leave the other values as they are, and press **Deploy**.
6. When it finishes, open **Apps > adamrms > HTTP Settings**, press **Enable HTTPS**, tick **Force HTTPS**, and press **Save & Restart**.

<RepoFile path="deploy/caprover/adamrms.yml" content={template} />

This file is [`deploy/caprover/adamrms.yml`](https://github.com/adam-rms/adam-rms/blob/main/deploy/caprover/adamrms.yml) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/caprover/adamrms.yml)).

The first start sets up the database, which takes a couple of minutes. Then open the address, log in with the username `username` and the password `password!`, change that password straight away, and carry on with [After installing](../after-install.md).

## Using your own domain

Connect the domain under **HTTP Settings**, enable HTTPS for it, then change `CONFIG_ROOTURL` under **App Configs > Environmental Variables** to the `https://` address of that domain, and save.

## Backups and upgrading

The database is in the volume of the `adamrms-db` app, and uploaded files in the `adamrms-files` volume. Back them up as [Backups](../backups.md#other-installs) describes.

To upgrade, take a backup, then on the app's **Deployment** tab deploy the image `ghcr.io/adam-rms/adam-rms:latest` (or a specific release) with **Deploy via ImageName**. See [Upgrading](../upgrading.md).
