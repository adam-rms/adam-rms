---
sidebar_position: 2
title: DigitalOcean
---

import RepoFile from "@site/src/components/RepoFile";
import appSpec from "@site/../deploy/digitalocean/app.yaml?raw";

There are two ways to run AdamRMS on DigitalOcean. For almost everyone, a **Droplet** is the right one: it is one server at one price, with the database and uploaded files on it. **App Platform** runs the container for you, but needs a separate managed database and a Spaces bucket, which makes it several times the cost.

## A Droplet (recommended)

1. In the DigitalOcean control panel, choose **Create > Droplets**.
2. Choose a region near you, the **Ubuntu 24.04** image, and a size with at least 2GB of memory.
3. Under **Advanced options**, tick **Add Initialization scripts**, and paste in the file from the [cloud servers guide](./cloud-server.md), with your domain name after `ADAMRMS_DOMAIN=`.
4. Create the Droplet.
5. Add a DNS **A** record for your domain name, pointing at the Droplet's IP address.

About five minutes later AdamRMS is at `https://` your domain. Log in with the username `username` and the password `password!`, and change that password straight away.

The [cloud servers guide](./cloud-server.md) has the detail, including how to watch the install and what to do without a domain name. Turn on the Droplet's **Backups** option as well: it is the simplest protection against losing the whole server.

A Cloud Firewall, if you use one, needs to allow inbound ports 80 and 443.

## App Platform

:::caution Not yet confirmed
This App Spec replaces an earlier one that built AdamRMS from source. It has been checked against DigitalOcean's documentation, but the maintainers have not run it on App Platform. If you use it, please [tell us how it went](https://github.com/adam-rms/adam-rms/discussions).
:::

App Platform containers have no disk that survives a redeploy, and its built-in development databases are PostgreSQL only, so two more things are needed first:

1. **A Managed MySQL database cluster** (**Create > Databases > MySQL**). In its **Users & Databases** tab, add a user called `adamrms` and a database called `adamrms`.
2. **A Spaces bucket** for uploaded files, and a Spaces access key for it (**API > Spaces Keys**). See [File & Image Storage](../s3-storage.md) for how AdamRMS uses a bucket.

Then save this App Spec as `app.yaml`, and replace each value marked `CHANGE`:

<RepoFile path="deploy/digitalocean/app.yaml" title="app.yaml" content={appSpec} />

This file is [`deploy/digitalocean/app.yaml`](https://github.com/adam-rms/adam-rms/blob/main/deploy/digitalocean/app.yaml) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/digitalocean/app.yaml)).

Create the app with [`doctl`](https://docs.digitalocean.com/reference/doctl/):

```sh
doctl apps create --spec app.yaml
```

or in the control panel, by creating an app from the container image `ghcr.io/adam-rms/adam-rms` and then replacing its App Spec (**Settings > App Spec > Edit**) with this one.

When the app is live, open the address App Platform gives it and log in with the username `username` and the password `password!`.

To use your own domain, add it under **Settings > Domains**, then change `CONFIG_ROOTURL` in the app's environment variables to the `https://` address of that domain.
