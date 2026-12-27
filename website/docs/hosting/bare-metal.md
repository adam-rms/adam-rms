---
sidebar_position: 2.6
title: Installing without Docker
---

AdamRMS is a PHP application with a MySQL database, so it can be installed directly on a server (or a virtual machine, or an LXC container) without Docker. The [Docker image](./intro.md) remains the route we test and recommend: this guide follows what the image's [Dockerfile](https://github.com/adam-rms/adam-rms/blob/main/Dockerfile) does, and you take on keeping PHP and the web server up to date yourself.

The commands below are for Debian and Ubuntu. Other systems need the same pieces under different package names.

## What you need

- **PHP 8.3**, with the `gd`, `mysqli`, `pdo_mysql`, `intl`, `zip`, `mbstring`, `curl` and `opcache` extensions. PHP 8.4 is untested.
- **MySQL 8** or **MariaDB**
- **Apache** (with `mod_php` or PHP-FPM) or **nginx** with PHP-FPM
- [**Composer**](https://getcomposer.org/download/) and `git`
- A domain name and an HTTPS certificate. Camera barcode scanning only works over HTTPS, as browsers don't give pages loaded over `http` access to the camera.

Ubuntu 24.04 includes PHP 8.3. On Debian, or another Ubuntu release, add a PHP 8.3 package source such as [deb.sury.org](https://deb.sury.org) first.

```sh
sudo apt install git unzip mysql-server \
    php8.3-cli php8.3-fpm php8.3-gd php8.3-mysql php8.3-intl php8.3-zip php8.3-mbstring php8.3-curl php8.3-xml php8.3-opcache
```

## 1. Create the database

```sh
sudo mysql
```

```sql
CREATE DATABASE adamrms CHARACTER SET utf8mb4;
CREATE USER 'adamrms'@'localhost' IDENTIFIED BY 'CHANGE-ME';
GRANT ALL PRIVILEGES ON adamrms.* TO 'adamrms'@'localhost';
```

## 2. Download AdamRMS

Check out a [release](https://github.com/adam-rms/adam-rms/releases) rather than the `main` branch, and install its PHP dependencies. Replace `v1.96.8` with the release you want.

```sh
sudo git clone --branch v1.96.8 https://github.com/adam-rms/adam-rms.git /var/www/adamrms
cd /var/www/adamrms
sudo composer install --no-dev --optimize-autoloader

# The version number shown in the footer
sudo mkdir -p src/version && echo "v1.96.8" | sudo tee src/version/TAG.txt

# Where uploaded files are kept. It must be writable by the web server, and is deliberately outside the web root
sudo mkdir -p storage && sudo chown www-data:www-data storage
```

Only the `src` folder is served to browsers. `vendor`, `db`, `bin` and `storage` sit beside it and must not be reachable over the web.

## 3. Settings

AdamRMS reads its database details from environment variables. The web server needs them, and so do the commands you run yourself (database migrations, `bin/file-storage.php`), so keep them in one file. Create `/etc/adamrms.env`, readable only by root:

```sh
export DB_HOSTNAME=localhost
export DB_DATABASE=adamrms
export DB_USERNAME=adamrms
export DB_PASSWORD=CHANGE-ME
export DB_PORT=3306
export CONFIG_ROOTURL=https://rms.example.com
export CONFIG_FILES_ENABLED=Enabled
export CONFIG_FILES_STORAGE_DRIVER=Local
export CONFIG_FILES_LOCAL_PATH=/var/www/adamrms/storage
```

`CONFIG_ROOTURL` is the exact address people will use, without a trailing slash. With it set, a new installation goes straight to the login page; without it, the first visitor is asked for it in a setup form that anyone can submit.

Any other setting can be added here too, as `CONFIG_` followed by its key, or changed from within AdamRMS once it is running; the [Configuration Reference](./configuration-reference.md) lists them all. A setting given here always wins over one saved inside AdamRMS, and shows as locked on its configuration page. The JWT signing key is generated for you in the next step.

Whatever you put in this file must also reach the web server (the PHP-FPM pool or `SetEnv` lines below), or AdamRMS won't see it. Once the site is running, check that it does with:

```sh
sudo sh -c '. /etc/adamrms.env && php8.3 bin/config.php check'
```

This lists the settings that come from the environment, and warns about any value that can't be used or name that isn't recognised. It reads `/etc/adamrms.env`, so it can't tell you about a line missing from the pool file: the configuration page shows what the web server itself sees.

## 4. Create the database tables

```sh
cd /var/www/adamrms
sudo sh -c '. /etc/adamrms.env && php8.3 vendor/bin/phinx migrate -e production && php8.3 vendor/bin/phinx seed:run -e production'
```

The second command creates the first user, and does nothing if there already is one.

## 5. PHP settings

Create `/etc/php/8.3/fpm/conf.d/99-adamrms.ini` (with Apache's `mod_php`, `/etc/php/8.3/apache2/conf.d/99-adamrms.ini`). These are the settings the Docker image uses:

```ini
post_max_size=64M
upload_max_filesize=64M
memory_limit=256M
max_execution_time=600
expose_php=Off
display_errors=Off
log_errors=On

opcache.enable=1
opcache.memory_consumption=192
opcache.interned_strings_buffer=16
opcache.max_accelerated_files=20000
```

OPcache makes a large difference: without it, PHP compiles every file again on every request and pages take several times longer.

With PHP-FPM, pass the settings from step 3 to PHP by adding them to the pool, at the end of `/etc/php/8.3/fpm/pool.d/www.conf`. PHP-FPM clears the environment it was started with, so they have to be listed here:

```ini
env[DB_HOSTNAME] = localhost
env[DB_DATABASE] = adamrms
env[DB_USERNAME] = adamrms
env[DB_PASSWORD] = CHANGE-ME
env[DB_PORT] = 3306
env[CONFIG_ROOTURL] = https://rms.example.com
env[CONFIG_FILES_ENABLED] = Enabled
env[CONFIG_FILES_STORAGE_DRIVER] = Local
env[CONFIG_FILES_LOCAL_PATH] = /var/www/adamrms/storage
```

Then `sudo systemctl restart php8.3-fpm`.

## 6. Web server

The web root is the `src` folder, PHP files are run by PHP, and a page that doesn't exist is answered by `/404.php`. Both examples expect a certificate from Let's Encrypt (`sudo certbot certonly`), and allow the same 64MB uploads as PHP above.

### nginx with PHP-FPM

```sh
sudo apt install nginx
```

`/etc/nginx/sites-available/adamrms`, linked into `/etc/nginx/sites-enabled`:

```nginx
server {
    listen 443 ssl;
    server_name rms.example.com;

    ssl_certificate     /etc/letsencrypt/live/rms.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/rms.example.com/privkey.pem;

    root /var/www/adamrms/src;
    index index.php;
    error_page 404 /404.php;
    client_max_body_size 64m;
    server_tokens off;

    location ~ \.php$ {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
        fastcgi_read_timeout 600s;
    }
}

server {
    listen 80;
    server_name rms.example.com;
    return 301 https://$host$request_uri;
}
```

### Apache

```sh
sudo apt install apache2
sudo a2enmod ssl proxy_fcgi setenvif
sudo a2enconf php8.3-fpm
```

`/etc/apache2/sites-available/adamrms.conf`, enabled with `sudo a2ensite adamrms`:

```apache
ServerTokens Prod
ServerSignature Off

<VirtualHost *:443>
    ServerName rms.example.com
    DocumentRoot /var/www/adamrms/src

    SSLEngine on
    SSLCertificateFile /etc/letsencrypt/live/rms.example.com/fullchain.pem
    SSLCertificateKeyFile /etc/letsencrypt/live/rms.example.com/privkey.pem

    <Directory /var/www/adamrms/src>
        Require all granted
        AllowOverride None
        DirectoryIndex index.php
        ErrorDocument 404 /404.php
    </Directory>
</VirtualHost>

<VirtualHost *:80>
    ServerName rms.example.com
    Redirect permanent / https://rms.example.com/
</VirtualHost>
```

If you use `mod_php` (`libapache2-mod-php8.3`) instead of PHP-FPM, there is no pool file: give PHP the settings from step 3 with a `SetEnv` line for each inside the first `<VirtualHost>`, such as `SetEnv DB_HOSTNAME localhost`.

## 7. Log in

Open your site and log in with the username `username` and the password `password!`, then change the password straight away.

If you see "Could not connect to database", PHP isn't receiving the settings from step 3 or 5. PHP errors are written to the web server's error log (`/var/log/nginx/error.log` or `/var/log/apache2/error.log`), and are never shown in the browser.

## Upgrading

Back up the database and the `storage` folder first - migrations change the database.

```sh
cd /var/www/adamrms
sudo git fetch --tags && sudo git checkout v1.96.9
sudo composer install --no-dev --optimize-autoloader
echo "v1.96.9" | sudo tee src/version/TAG.txt
sudo sh -c '. /etc/adamrms.env && php8.3 vendor/bin/phinx migrate -e production'
sudo systemctl restart php8.3-fpm
```

Settings in the environment now win over those saved inside AdamRMS, where before they were ignored once a value had been saved. Before upgrading, check every `CONFIG_` line in `/etc/adamrms.env` and the PHP-FPM pool (or your `SetEnv` lines) still holds the value you want: see [Upgrading from earlier versions](./configuration-reference.md#upgrading-from-earlier-versions).

The default email provider is now SMTP. Upgrading keeps Sendgrid for an installation that has a Sendgrid API key, but the migration only sees the settings in `/etc/adamrms.env`: if you set `CONFIG_EMAILS_PROVIDER` or `bCMS__SendGridAPIKEY` only in the PHP-FPM pool or with `SetEnv`, add them to that file before migrating, or check **Email provider** in the configuration menu afterwards.

Restarting PHP matters: it clears OPcache, and AdamRMS keeps compiled copies of its page templates in PHP's temporary folder (`/tmp`), which Debian and Ubuntu give PHP-FPM and Apache privately and empty on restart. If your system doesn't do that and pages look out of date after an upgrade, delete the two-character folders of `.php` files AdamRMS has made in `/tmp`.
