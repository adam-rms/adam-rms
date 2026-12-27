---
sidebar_position: 1
title: Self-Hosting
---

# Self-Hosting AdamRMS

:::info Looking for hosted AdamRMS?
This guide is for running the open source edition of AdamRMS on your own server. If you want a hosted account instead, create one at [adam-rms.com](https://adam-rms.com).
:::

AdamRMS runs anywhere that can run a Docker container and a MySQL database: a rented cloud server, a NAS in the stores, a mini PC under a desk, or a Kubernetes cluster. Pick where you want to run it below, and each guide takes you from nothing to a working install.

## Choose how to install

### On a server

| Where | How | Guide |
|---|---|---|
| **Any Linux server or VM** (Ubuntu, Debian...) | One script: installs Docker, AdamRMS, a database and HTTPS | [Install script](./install/script.md) |
| **A new cloud server** (DigitalOcean, Hetzner, AWS, Vultr, Linode, Oracle...) | Paste one file when creating the server and it installs itself | [Cloud servers](./platforms/cloud-server.md) |
| **A machine that already has Docker** (including Windows and macOS) | Docker Compose | [Docker Compose](./install/docker-compose.md) |
| **Proxmox** | A Debian or Ubuntu VM, then the install script | [Install script](./install/script.md#proxmox) |
| **A server without Docker** | PHP, MySQL and Apache or nginx, set up by hand | [Installing without Docker](./bare-metal.md) |

### On a NAS or home server

| Where | How | Guide |
|---|---|---|
| **Synology** | Container Manager project | [Synology](./platforms/synology.md) |
| **QNAP** | Container Station application | [QNAP](./platforms/qnap.md) |
| **TrueNAS** | Install via YAML | [TrueNAS](./platforms/truenas.md) |
| **Unraid** | Docker template | [Unraid](./platforms/unraid.md) |
| **CasaOS and ZimaOS** | Custom app | [CasaOS](./platforms/casaos.md) |

### On a server management panel

| Where | How | Guide |
|---|---|---|
| **Coolify** | Docker Compose service, with the domain and passwords filled in for you | [Coolify](./platforms/coolify.md) |
| **Dokploy** | Compose template | [Dokploy](./platforms/dokploy.md) |
| **CapRover** | One-click app | [CapRover](./platforms/caprover.md) |
| **Portainer** (and Dockge, Komodo, OpenMediaVault) | Stack from the AdamRMS repository | [Portainer](./platforms/portainer.md) |

### On a hosted platform

| Where | How | Guide |
|---|---|---|
| **DigitalOcean** | A Droplet that installs itself, or App Platform | [DigitalOcean](./platforms/digitalocean.md) |
| **Render** | Blueprint | [Render](./platforms/render.md) |
| **Railway** | A MySQL service and the AdamRMS image | [Railway](./platforms/railway.md) |
| **Kubernetes** | Helm chart | [Kubernetes](./platforms/kubernetes.md) |

Not sure? For a business that wants AdamRMS reachable from anywhere, rent a small cloud server and use the [install script](./install/script.md): it is the route with the fewest steps, and it sets up HTTPS for you. To keep everything on your own premises, use the guide for your NAS.

Every installer is a file in the [`deploy` folder of the repository](https://github.com/adam-rms/adam-rms/tree/main/deploy). If your platform isn't listed, anything that runs Docker Compose can use the [Docker Compose](./install/docker-compose.md) files, and [contributions of new installers](https://github.com/adam-rms/adam-rms/tree/main/deploy#adding-an-installer) are welcome.

## What you need

- **A machine** with a 64-bit Intel/AMD or ARM processor, 2GB of memory and 10GB of disk. A Raspberry Pi 4 or 5 with a 64-bit operating system works.
- **A domain name**, such as `rms.example.com`, if AdamRMS should be reachable from outside your building. This is what makes HTTPS possible, and some features need HTTPS: browsers only allow [camera barcode scanning](./install/https.md) over HTTPS, and Google and Microsoft sign-in only return to an `https` address.
- **Somewhere to send email from**, if you want AdamRMS to send notifications and password resets. Any SMTP mailbox will do, and it can be [set up later](./email.md).

## What gets installed

Every installer sets up the same three things:

- **AdamRMS**, from its [Docker image](https://github.com/adam-rms/adam-rms/pkgs/container/adam-rms) `ghcr.io/adam-rms/adam-rms`. It contains the PHP application and the Apache web server, and listens on port 80 over plain `http`.
- **A MySQL database**, which holds everything except uploaded files. MariaDB works too.
- **Somewhere to keep uploaded files**: a folder or volume on the server, or [S3-compatible storage](./s3-storage.md).

Most also set up HTTPS, either with a certificate from Let's Encrypt or through the platform's own proxy.

## After installing

:::warning Change the default password
A new installation has one user, with the username `username` and the password `password!`. It has full access to everything, so log in and change its password straight away.
:::

Every setting can be given either on the Configuration page inside AdamRMS or as an environment variable, and an environment variable always wins. The [Configuration Reference](./configuration-reference.md) lists them all.

[After installing](./after-install.md) covers the first login and the settings worth changing on day one. Then set up [backups](./backups.md) before you put real data in, and read [upgrading](./upgrading.md) so that you know how to move to new versions.

## Licence and support

AdamRMS is distributed under the [GNU Affero General Public License v3.0](https://github.com/adam-rms/adam-rms/blob/main/LICENSE), and is provided "as is". It is supported by its community: ask questions in [GitHub Discussions](https://github.com/adam-rms/adam-rms/discussions), and report problems with these guides [as an issue](https://github.com/adam-rms/adam-rms/issues/new?assignees=&labels=documentation&projects=&title=%5BDocs+Issue%5D+%3Ctitle%3E).

Guides marked **not yet confirmed** were written from the platform's documentation and have not been run on the live platform by the maintainers. If you use one, please tell us how it went.
