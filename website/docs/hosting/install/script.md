---
sidebar_position: 1
title: Install script (any Linux server)
---

import RepoFile from "@site/src/components/RepoFile";
import installScript from "@site/../deploy/install.sh?raw";

The install script sets AdamRMS up on any Linux server in one step. It is the quickest way to a production install, and it works the same on a rented cloud server, a virtual machine, a Raspberry Pi or a spare PC.

It installs Docker if the server doesn't have it, then sets up AdamRMS, a MySQL database and, when you give it a domain name, HTTPS with a certificate that renews itself. Under the bonnet it uses the same files as the [Docker Compose guide](./docker-compose.md), so everything in that guide applies afterwards.

## What you need

- A server running a current Linux, such as Ubuntu 24.04 or Debian 12, with 2GB of memory. 64-bit Intel/AMD and 64-bit ARM both work.
- To log in to it as `root`, or as a user who can use `sudo`.
- For HTTPS: a domain name (such as `rms.example.com`) with a DNS record pointing at the server, and ports 80 and 443 open to the internet.

## Run it

```sh
curl -fsSL https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/install.sh -o install.sh
sudo bash install.sh
```

The script asks for your domain name. Give it one and AdamRMS is served at `https://` that domain. Leave it empty and AdamRMS is served over plain `http` on port 8080, which is fine for trying it out or for a server that is only reachable inside your building, and [HTTPS can be added later](./https.md).

After a few minutes it prints the address to open. Log in with the username `username` and the password `password!`, change that password straight away, and carry on with [After installing](../after-install.md).

### Without questions

Every answer can be given up front, which is how to run the script from another script:

```sh
sudo bash install.sh --domain rms.example.com --yes
```

| Option | What it does |
|---|---|
| `--domain NAME` | The domain name AdamRMS is served at, over HTTPS. Without it, AdamRMS is served over plain `http`. |
| `--behind-proxy` | You already run a reverse proxy that provides HTTPS for the domain. AdamRMS then listens on `http://127.0.0.1:8080` only, for [your proxy to pass requests to](./https.md#using-your-own-reverse-proxy). |
| `--port PORT` | The port for plain `http`. The default is 8080. |
| `--url URL` | The exact address people will open AdamRMS at, when it is not what the options above imply. |
| `--dir PATH` | Where to install. The default is `/opt/adamrms`. |
| `--version TAG` | The AdamRMS [release](https://github.com/adam-rms/adam-rms/releases) to run, such as `v1.208.0`. The default is the latest. |
| `--no-docker` | Stop if Docker is missing, rather than installing it. |
| `--yes` | Ask no questions. |

## What it leaves on the server

Everything is in one folder, `/opt/adamrms`:

| File | What it is |
|---|---|
| `docker-compose.yml` | The containers: AdamRMS, MySQL and the Caddy web server for HTTPS. |
| `.env` | Your settings: the address, the version and the generated database passwords. |
| `backup.sh`, `restore.sh` | [Back up and restore](../backups.md) the database and uploaded files. |
| `backups/` | Where `backup.sh` puts its backups. |

The database and the uploaded files are in Docker volumes, which survive upgrades and restarts.

## Upgrading

Run the script again. It keeps your settings, takes a backup, then moves to the newest version of AdamRMS:

```sh
sudo bash install.sh
```

See [Upgrading](../upgrading.md) for choosing which version to run.

## Proxmox

On Proxmox, create a virtual machine running Debian or Ubuntu, with 2GB of memory and 10GB of disk, and run the script inside it. A virtual machine is the simplest place to run Docker on Proxmox. An LXC container also works if it is unprivileged with the **nesting** feature turned on.

To do without Docker entirely, an LXC container can follow [Installing without Docker](../bare-metal.md).

## The script

Read it before you run it:

<RepoFile path="deploy/install.sh" language="bash" content={installScript} />

This file is [`deploy/install.sh`](https://github.com/adam-rms/adam-rms/blob/main/deploy/install.sh) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/install.sh)).
