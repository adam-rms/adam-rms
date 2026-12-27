---
sidebar_position: 1
title: Self-Hosting
---

import Tabs from "@theme/Tabs";
import TabItem from "@theme/TabItem";

# Self-Hosting AdamRMS

:::info Looking for hosted AdamRMS?
This guide is for running the open source edition of AdamRMS on your own server. If you want a hosted account instead, create one at [adam-rms.com](https://adam-rms.com).
:::

The AdamRMS dashboard is packaged as a Docker image, which is stored in the GitHub Image repository. We recommend you deploy this on managed infrastructure (such as AWS or DigitalOcean), but this guide will be generic, and not make use of platform-specific tools where possible.

:::note Before you start
This guide assumes you have a good understanding of deploying web infrastructure, and it will not give specific commands, or guidance for how to manage areas such as DNS.
:::

:::info
AdamRMS is distributed under the [GNU Affero General Public License v3.0](https://github.com/adam-rms/adam-rms/blob/main/LICENSE) and therefore is provided "AS IS".  
The documentation on this page is delivered as guidance and advice, and it is believed to be correct and working at the time of writing. Any comments are greatly appreciated, and should be [submitted as an issue.](https://github.com/adam-rms/adam-rms/issues/new?assignees=&labels=documentation&projects=&title=%5BDocs+Issue%5D+%3Ctitle%3E)
:::

## What You need

- A Domain AdamRMS will be deployed to - eg. `rms.example.com`
- [The AdamRMS docker image](https://github.com/adam-rms/adam-rms/pkgs/container/adam-rms)
- A MySQL or MariaDB Database

### Optional Features you can setup later on

- [File storage](./s3-storage) - if you want to store images & files, in a folder on the server or in S3-compatible storage
- [A SendGrid account](./email) - for emails
- [Developer Google and Microsoft accounts](./auth) - for Advanced sign-in options
- [Sentry](./sentry) - for error logging

## The Container

The container is based on the PHP Apache2 image, and requires a number of environment variables to be set.

- `DB_HOSTNAME` the hostname of the database that the docker container can reach
- `DB_DATABASE` the name of the database
- `DB_USERNAME` the username that the container will use to connect to the database
- `DB_PASSWORD` the password for the database user
- `DB_PORT` the port that the database is listening on, will default to `3306`
- `CONFIG_ROOTURL` the exact address people will use to reach AdamRMS, such as `https://rms.example.com`, without a trailing slash. This one is not strictly required, but set it: see [Configuration](#configuration) below

The Docker image of AdamRMS can be found in the project's [GitHub package repository](https://github.com/adam-rms/adam-rms/pkgs/container/adam-rms), and you can pull it by running:

```sh
docker pull ghcr.io/adam-rms/adam-rms:latest
```

A MySQL-compatible database is required by the docker image, and we know of success with both MySQL and MariaDB deployments. As with all projects, we recommend you follow security best practices when it comes to your database, as this will be the main store of user data.

Database migrations are applied each time the docker image is run, and so updates will be automatically applied. The container waits up to 60 seconds for the database to accept connections before it does so (set `DB_WAIT_SECONDS` to change this), and stops with the reason in its log if the database can't be reached or a migration fails. Back up your database before moving to a new version.

AdamRMS listens on port 80 inside the container, over plain `http`. Put a reverse proxy that provides HTTPS in front of it: among other things, browsers only allow camera barcode scanning over HTTPS.

PHP errors are written to the container's log (`docker logs`), and never shown to visitors. The image has a health check, which reports the container as healthy once it is answering requests and can reach the database.

## Configuration

Apart from the database details above, every setting can be given either on the configuration page inside AdamRMS or with an environment variable named `CONFIG_` followed by the setting's key. An environment variable always wins, and a setting it sets is locked on the configuration page. The [Configuration Reference](./configuration-reference) lists every setting and its variable, and explains how to keep secrets in files.

On a new installation, AdamRMS generates its own JWT signing key. If `CONFIG_ROOTURL` is set, it then goes straight to the login page. If it is not, the first person to open the site is asked for the address in a setup form that anyone can submit, so always set `CONFIG_ROOTURL` on an installation others can reach. See [First-run setup](./configuration-reference#first-run-setup).

Each time the container starts it logs which settings come from environment variables, and warns about any variable it can't use or doesn't recognise.

## Docker Compose

We have provided a [simple docker-compose file](./minimal-docker-compose) that will start the AdamRMS container and a MySQL container. This is a good starting point for trying AdamRMS out. For production, use the [docker-compose file with HTTPS](./production-docker-compose), which adds a reverse proxy that obtains a certificate for your domain. The [advanced docker-compose file](./advanced-docker-compose) is an example of a larger setup, with a Cloudflare tunnel, monitoring and database backups.

## Without Docker

AdamRMS can also be [installed directly on a server](./bare-metal) with PHP 8.3, MySQL and Apache or nginx.

:::warning
A new installation of AdamRMS will, by default, create a new user with the username `username` and the password `password!`. This user will have full access to the system, and so you must login to this account and change the password as soon as possible.
:::
