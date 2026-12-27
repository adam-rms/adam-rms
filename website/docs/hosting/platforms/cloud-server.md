---
sidebar_position: 1
title: Cloud servers (DigitalOcean, Hetzner, AWS...)
---

import RepoFile from "@site/src/components/RepoFile";
import userData from "@site/../deploy/cloud-init/user-data.yaml?raw";

Almost every cloud provider lets you hand a new server a script to run the first time it starts, in a box called **User data** or **Cloud-init**. Paste the file below into it, and the server installs Docker and AdamRMS by itself, using the [install script](../install/script.md).

This works on DigitalOcean, Hetzner Cloud, AWS (EC2 and Lightsail), Vultr, Linode (Akamai), Oracle Cloud, Scaleway, OVHcloud, Azure and Google Cloud, among others.

## 1. Create the server

Choose:

- **Image**: Ubuntu 24.04, or Debian 12 or newer
- **Size**: 2GB of memory or more
- **Firewall or security group**: allow ports 80 and 443 from anywhere, and port 22 (SSH) from wherever you administer it. Without a domain name, allow port 8080 instead of 80 and 443.

Find the box for user data. On DigitalOcean it is under **Advanced options > Add Initialization scripts**. On Hetzner it is **Cloud config**. On AWS it is **Advanced details > User data**. On Vultr it is **Cloud-Init User-Data**.

Paste this in, with your domain name after `ADAMRMS_DOMAIN=`:

<RepoFile path="deploy/cloud-init/user-data.yaml" title="User data" content={userData} />

This file is [`deploy/cloud-init/user-data.yaml`](https://github.com/adam-rms/adam-rms/blob/main/deploy/cloud-init/user-data.yaml) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/cloud-init/user-data.yaml)).

Then create the server.

## 2. Point your domain at it

As soon as the provider shows the server's public IP address, add a DNS **A** record for your domain name pointing at it. The HTTPS certificate is issued once the record is in place. If the install finishes before the record has spread, the certificate is obtained a few minutes later by itself.

## 3. Open AdamRMS

The install takes about five minutes. Then open `https://` your domain, log in with the username `username` and the password `password!`, change that password straight away, and carry on with [After installing](../after-install.md).

To watch the install, or to see what went wrong, log in to the server over SSH and read its log:

```sh
tail -f /var/log/adamrms-install.log
```

## Without a domain name

Leave `ADAMRMS_DOMAIN=` empty and AdamRMS is served over plain `http` on port 8080: open `http://` the server's IP address `:8080`. AdamRMS asks you to confirm its address the first time you open it. Anyone who reaches that page first can answer instead of you, so open it as soon as the install finishes.

Plain `http` is for trying AdamRMS out. Passwords cross the internet unencrypted, and camera barcode scanning doesn't work. To add a domain later, edit `/opt/adamrms/.env` on the server as [HTTPS and reverse proxies](../install/https.md#the-built-in-option) describes.

## Afterwards

The server is now a standard [install script](../install/script.md) install, in `/opt/adamrms`. Backups, upgrades and settings all work as that guide describes. Turn on your provider's own server backups or snapshots as well.
