---
sidebar_position: 20
title: Portainer
---

In Portainer, AdamRMS is a **stack**, deployed straight from the AdamRMS repository using the standard [Docker Compose file](../install/docker-compose.md). The same approach works in Dockge, Komodo and OpenMediaVault's Compose plugin, which all take a Compose file and a set of environment variables.

## Install

1. In Portainer, choose your environment, then **Stacks > Add stack**. Call it `adamrms`.
2. Choose **Repository** as the build method, and enter:

   | Field | Value |
   |---|---|
   | Repository URL | `https://github.com/adam-rms/adam-rms` |
   | Repository reference | `refs/heads/main` |
   | Compose path | `deploy/docker-compose/docker-compose.yml` |

3. Under **Environment variables**, add:

   | Name | Value |
   |---|---|
   | `CONFIG_ROOTURL` | The exact address people will open AdamRMS at, such as `https://rms.example.com` or `http://192.168.1.10:8080` |
   | `DB_PASSWORD` | A long random password |
   | `DB_ROOT_PASSWORD` | Another long random password |

   Then, depending on how it will be reached:

   | To | Also add |
   |---|---|
   | Serve it over HTTPS at your own domain, with a certificate obtained for you | `DOMAIN` = your domain name, and `COMPOSE_PROFILES` = `https`. The server's ports 80 and 443 must be free and open to the internet. |
   | Reach it over plain `http` on your network, or from another reverse proxy | `HTTP_BIND` = `0.0.0.0`, and `HTTP_PORT` if 8080 is taken |

4. Press **Deploy the stack**.

The first start sets up the database, which takes a couple of minutes. Then open the address, log in with the username `username` and the password `password!`, change that password straight away, and carry on with [After installing](../after-install.md).

If you would rather paste the file than point at the repository, choose **Web editor** and paste in the file from the [Docker Compose guide](../install/docker-compose.md#docker-composeyml). The environment variables are the same.

## Backups

Back the database up with `mysqldump` from the stack's `db` container, and the uploaded files from the `adamrms_files` volume, as [Backups](../backups.md#other-installs) describes.

## Upgrading

Open the stack and press **Pull and redeploy**, after taking a backup. See [Upgrading](../upgrading.md).
