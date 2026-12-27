---
sidebar_position: 3
title: Simple Docker Compose
---

This is a simple Docker Compose configuration for running AdamRMS with a MySQL database. This configuration is suitable for development and testing purposes, but is not recommended for production use - use the [Docker Compose configuration with HTTPS](./production-docker-compose) for that.

It starts up a MySQL database and an AdamRMS instance, and links them together. AdamRMS is then at [http://localhost:8080](http://localhost:8080). Uploaded files are kept in a Docker volume using [local file storage](./s3-storage#local-storage). The database is exposed on port 3306, so you can connect to it from your local machine.

Place the following `docker-compose.yml` file in the same directory as the `.env` file below, and then run `docker compose up -d` to start the services.

```yaml
services:
  db:
    image: index.docker.io/mysql/mysql-server:8.0
    command: --default-authentication-plugin=mysql_native_password --innodb-thread-concurrency=0 --sort_buffer_size=512K
    container_name: db
    ports: # Remove this if you would like to keep the database on the local machine only (recommended)
      - 3306:3306
    volumes:
      - db_data:/var/lib/mysql
      - /etc/localtime:/etc/localtime:ro
    restart: always
    environment:
      - MYSQL_DATABASE=adamrms
      - MYSQL_ROOT_HOST=%
      - MYSQL_USER=userDocker
      - MYSQL_PASSWORD=passDocker
    env_file:
      - .env
    healthcheck:
      test:
        [
          "CMD",
          "mysqladmin",
          "ping",
          "-h",
          "localhost",
          "-u",
          "root",
          "-p$$MYSQL_ROOT_PASSWORD",
        ]
      timeout: 20s
      retries: 10
  adamrms:
    image: ghcr.io/adam-rms/adam-rms:latest
    container_name: adamrms
    restart: always
    depends_on:
      db:
        condition: service_healthy
    ports: # AdamRMS listens on port 80 inside the container; this makes it reachable on port 8080 of this machine
      - 8080:80
    environment:
      # The address you will open AdamRMS at. Change this if you are not browsing from the machine running Docker
      - CONFIG_ROOTURL=http://localhost:8080
      - DB_HOSTNAME=db
      - DB_DATABASE=adamrms
      - DB_USERNAME=userDocker
      - DB_PASSWORD=passDocker
      - DB_PORT=3306
      # Keep uploaded files in the adamrms_files volume (see File & Image Storage)
      - CONFIG_FILES_ENABLED=Enabled
      - CONFIG_FILES_STORAGE_DRIVER=Local
    volumes:
      - adamrms_files:/var/www/html/storage
volumes:
  db_data: {}
  adamrms_files: {}
```

## Environment Variables

Place the following environment variables in a `.env` file in the same directory as the `docker-compose.yml` file.

```bash
# For the remote mysql access, set a root password
MYSQL_ROOT_PASSWORD=YOURTOPSECRETPASSWORD
```

## Logging in

Open [http://localhost:8080](http://localhost:8080) and log in with the username `username` and the password `password!`, then change the password straight away.

:::note
Over plain `http`, browsers only allow camera barcode scanning on `localhost`. To scan with a phone or tablet's camera, AdamRMS needs to be served over HTTPS - see [Docker Compose with HTTPS](./production-docker-compose). USB and Bluetooth barcode scanners work either way.
:::
