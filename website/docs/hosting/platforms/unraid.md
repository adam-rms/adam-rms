---
sidebar_position: 13
title: Unraid
---

import RepoFile from "@site/src/components/RepoFile";
import template from "@site/../deploy/unraid/adamrms.xml?raw";

On Unraid, AdamRMS is a container on the **Docker** tab, added from a template. Unraid templates describe one container each, so the MySQL database it needs is a second container, which you install first.

:::caution Not yet confirmed
This template follows Unraid's template format, but the maintainers have not run it on Unraid. If you use it, please [tell us how it went](https://github.com/adam-rms/adam-rms/discussions).
:::

## 1. Install a database

1. On the **Apps** tab (Community Applications), search for **MariaDB** or **MySQL** and install one. The official `mariadb` and `mysql` templates both work.
2. In its settings, set a root password, a database called `adamrms`, a user called `adamrms` and a password for that user. Note the port it uses, which is 3306 unless you change it.

## 2. Make a folder for uploaded files

AdamRMS runs inside its container as user number 33, and the folder it keeps uploaded files in must belong to that user. Open the Unraid terminal and run:

```sh
mkdir -p /mnt/user/appdata/adamrms/files
chown -R 33:33 /mnt/user/appdata/adamrms/files
```

## 3. Add the AdamRMS template

In the Unraid terminal, download the template to where Unraid keeps your own templates:

```sh
wget -O /boot/config/plugins/dockerMan/templates-user/my-AdamRMS.xml https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/unraid/adamrms.xml
```

Then go to the **Docker** tab, press **Add Container**, and choose **AdamRMS** from the **Template** list. Fill in:

| Field | Value |
|---|---|
| Database host | The IP address of your Unraid server |
| Database port, name and user | As you set them in step 1 |
| Database password | The password of the `adamrms` database user |
| Address (Root URL) | The address you will open AdamRMS at, such as `http://192.168.1.10:8089`. Leave it empty and AdamRMS asks the first time it is opened. |

Press **Apply**. The first start sets up the database, which takes a couple of minutes. Then open the container's **WebUI**, log in with the username `username` and the password `password!`, change that password straight away, and carry on with [After installing](../after-install.md).

<RepoFile path="deploy/unraid/adamrms.xml" language="xml" content={template} />

This file is [`deploy/unraid/adamrms.xml`](https://github.com/adam-rms/adam-rms/blob/main/deploy/unraid/adamrms.xml) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/unraid/adamrms.xml)).

## HTTPS

To reach AdamRMS at an `https://` address, which camera barcode scanning needs, put a reverse proxy such as Nginx Proxy Manager or SWAG in front of it, or use a tunnel: see [HTTPS and reverse proxies](../install/https.md). Afterwards, [change the Root URL](../after-install.md#changing-the-address) to the new address.

## Backups and upgrades

Uploaded files are in `/mnt/user/appdata/adamrms/files`, so an appdata backup includes them. The database is in the database container's own appdata folder: back it up with `mysqldump`, as [Backups](../backups.md#other-installs) describes, rather than by copying its files while it runs.

To upgrade, press **Check for Updates** on the Docker tab and apply the update to AdamRMS, after taking a backup. See [Upgrading](../upgrading.md).

## Docker Compose instead

If you use the **Docker Compose Manager** plugin, the standard [Docker Compose files](../install/docker-compose.md) work on Unraid as they do anywhere else, and include the database.
