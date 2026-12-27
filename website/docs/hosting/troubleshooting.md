---
sidebar_position: 4.3
title: Troubleshooting
---

The first place to look is always the container's log. With Docker Compose that is:

```sh
docker compose logs --tail 100 adamrms
```

On a NAS or panel, open the `adamrms` container and choose **Logs**. The log shows the start-up steps, each request, and any PHP errors. Errors are never shown to visitors.

## The container keeps restarting

The log says why. The usual reasons:

| The log says | What it means |
|---|---|
| `Expected Environment Variables not set` | One of `DB_HOSTNAME`, `DB_DATABASE`, `DB_USERNAME` or `DB_PASSWORD` is missing. |
| `Could not connect to the database after 60 seconds` | The database isn't running, isn't reachable at `DB_HOSTNAME` and `DB_PORT`, or refused the username and password. The rest of the line is the database's own error. A database starting for the first time on a slow disk can need longer: set `DB_WAIT_SECONDS` to `300`. |
| `Access denied for user` | The password AdamRMS has doesn't match the one the database was created with. Changing the password in your install files later doesn't change it in the database: put the original back. |
| An error during `phinx migrate` | A database change failed. Restore your [backup](./backups.md) and [report it](https://github.com/adam-rms/adam-rms/issues), with the log. |

## The pages have no styling, or logging in goes to the wrong address

The **Root URL** doesn't match the address in your browser. AdamRMS builds every link from it, so it must be exactly the address people use: `https://` or `http://`, the right port, and no trailing slash.

If you can still reach the Configuration page, [change it there](./after-install.md#changing-the-address). If you can't log in at all:

1. If your install files set `CONFIG_ROOTURL` (the `.env` file of a Docker Compose install, or the environment variables on a platform), correct it there and restart AdamRMS.
2. If that doesn't change the address AdamRMS uses, a different one is saved in its database. Change it there directly. With Docker Compose:

   ```sh
   docker compose exec db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -u root adamrms -e "UPDATE config SET config_value=\"https://rms.example.com\" WHERE config_key=\"ROOTURL\""'
   ```

   On other installs, run the same `UPDATE` from any MySQL client connected to the AdamRMS database.

## Logging in works, then I'm logged out straight away

AdamRMS ties each login to the IP address it came from. Behind a reverse proxy, it reads that address from the `X-Forwarded-For` header, so a proxy that sends a different value on each request (or two proxies in a row that each add to it differently) breaks logins. Make sure your proxy sets the header itself: see [HTTPS and reverse proxies](./install/https.md#using-your-own-reverse-proxy).

## Camera barcode scanning doesn't work

Browsers only give a page the camera over HTTPS (or on `localhost`). See [HTTPS and reverse proxies](./install/https.md). USB and Bluetooth barcode scanners work without it.

## Uploading files fails

- **On every upload**: the folder AdamRMS keeps files in can't be written to. Inside the container, AdamRMS runs as the user `www-data` (user number 33), and the folder mounted at `/var/www/html/storage` must belong to it. Check with:

  ```sh
  docker compose exec adamrms php bin/file-storage.php status
  ```

  A Docker volume gets this right by itself. A folder from the host needs `chown -R 33:33` on it.

- **On large files only**: your reverse proxy has a lower upload limit than AdamRMS's 64MB. For nginx that is `client_max_body_size`.

- **With S3 storage**: see [File & Image Storage](./s3-storage.md).

## The HTTPS certificate isn't issued

With the built-in Caddy web server, look at its log: `docker compose logs caddy`. Let's Encrypt has to reach your server on ports 80 and 443 at the domain name you gave, so check that the DNS record points at the server's public address, and that no firewall (the server's own, or your hosting provider's) blocks those ports.

## Emails don't arrive

See [Emails](./email.md). Email is off until it is turned on in Configuration, and most providers reject a **From** address they haven't been told about.

## Getting help

Ask in [GitHub Discussions](https://github.com/adam-rms/adam-rms/discussions), and include which guide you followed, the version of AdamRMS you are running, and the log from around the time of the problem. Take passwords out of anything you post.
