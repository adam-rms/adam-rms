---
sidebar_position: 4.1
title: Backups
---

import RepoFile from "@site/src/components/RepoFile";
import backupScript from "@site/../deploy/docker-compose/backup.sh?raw";

An AdamRMS install keeps its data in two places, and a backup needs both:

- **The database**, which holds everything except uploaded files: assets, projects, clients, users and settings.
- **The uploaded files**: images and documents. With local file storage they are in a folder or volume on the server. With [S3-compatible storage](./s3-storage.md) they are in your bucket, which your storage provider can version and replicate for you.

Take a backup before every [upgrade](./upgrading.md), keep copies somewhere other than the server, and restore one now and then to check that it works.

## Docker Compose and install script installs

These installs come with two scripts, next to `docker-compose.yml` (in `/opt/adamrms` if you used the install script).

### Backing up

```sh
cd /opt/adamrms
./backup.sh
```

This writes a folder such as `backups/adamrms-20270131-030000`, containing `database.sql.gz` and `files.tar.gz`. AdamRMS keeps running while it does so. Give the script a folder to put the backup somewhere else, such as a mounted disk:

```sh
./backup.sh /mnt/backup-disk
```

### Backing up every night

Add a line to root's crontab (`sudo crontab -e`). This one backs up at 3am, and deletes backups that are more than 14 days old:

```
0 3 * * * cd /opt/adamrms && BACKUP_KEEP_DAYS=14 ./backup.sh
```

A backup on the same server doesn't survive the server being lost, so copy the `backups` folder elsewhere as well, with whatever you already use: `rsync` to another machine, [`rclone`](https://rclone.org) to cloud storage, or your hosting provider's own snapshots.

### Restoring

```sh
cd /opt/adamrms
./restore.sh backups/adamrms-20270131-030000
```

This replaces the database and the uploaded files with the ones in the backup, after asking you to confirm. To move AdamRMS to a new server, install it there, copy a backup folder across and restore it.

### The backup script

<RepoFile path="deploy/docker-compose/backup.sh" language="bash" content={backupScript} />

This file is [`deploy/docker-compose/backup.sh`](https://github.com/adam-rms/adam-rms/blob/main/deploy/docker-compose/backup.sh) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/docker-compose/backup.sh)).

## NAS installs

The [Synology](./platforms/synology.md), [QNAP](./platforms/qnap.md) and [TrueNAS](./platforms/truenas.md) files include a small container, `adamrms_backup`, which saves a copy of the database every night and deletes copies older than 14 days. Each guide says which folder they are in. Include that folder in the NAS's own backup job (Hyper Backup, Hybrid Backup Sync, or a replication task) so that copies leave the NAS.

To restore one, from a terminal on the NAS:

```sh
gunzip -c adamrms-20270131-0300.sql.gz | docker exec -i adamrms-adamrms_db-1 sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u adamrms adamrms'
```

`docker ps` shows the exact name of the database container.

Uploaded files are in the `files` folder on Synology, and in a Docker volume on QNAP and TrueNAS. `docker volume ls` shows its exact name, which ends in `adamrms_files`. To copy the files out of the volume:

```sh
docker run --rm -v adamrms_adamrms_files:/files -v /path/to/backup/folder:/backup alpine tar -czf /backup/files.tar.gz -C /files .
```

## Other installs

Whatever the platform, the two things to back up are the same:

- **The database**, with `mysqldump`, which every MySQL and MariaDB server and container includes:

  ```sh
  mysqldump -h HOST -u adamrms -p --single-transaction --no-tablespaces adamrms | gzip > adamrms.sql.gz
  ```

  Managed databases (DigitalOcean, Railway and so on) also take their own backups: check they are turned on.

- **The uploaded files**: the volume or folder mounted at `/var/www/html/storage`, or your S3 bucket.

Back up neither by copying the database's own files (`/var/lib/mysql`) while it is running: a copy taken that way may not be usable.
