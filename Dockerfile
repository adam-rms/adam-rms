# syntax=docker/dockerfile:1

################################################################################
# Composer Deps Stage
################################################################################

# Download dependencies as a separate step to take advantage of Docker's caching.
# Leverage bind mounts to composer.json and composer.lock to avoid having to copy 
# them into this layer. Also leverage a cache mount to /tmp/cache so that 
# subsequent builds don't have to re-download packages. Ignore platform requirements, 
# as we resolve those in the next stage. Composer scripts must run here (no --no-scripts):
# one of them removes the AWS services the app doesn't use, which is most of the SDK's size

FROM composer:lts AS deps

WORKDIR /app

RUN --mount=type=bind,source=composer.json,target=composer.json \
    --mount=type=bind,source=composer.lock,target=composer.lock \
    --mount=type=cache,target=/tmp/cache \
    composer install --no-dev --no-interaction --ignore-platform-reqs --optimize-autoloader

################################################################################
# PHP Build Stage
################################################################################

# A stage that contains the final, minimal running application, with full dependencies
# installed. This is based on _PHP 8.3_ with the apache web server.

# Useful documentation links:
# - https://github.com/docker-library/docs/tree/master/php#php-core-extensions
# - https://github.com/docker-library/docs/tree/master/php#how-to-install-more-php-extensions

FROM php:8.3-apache AS final

LABEL org.opencontainers.image.source=https://github.com/adam-rms/adam-rms
LABEL org.opencontainers.image.documentation=https://open-source.adam-rms.com/self-hosting
LABEL org.opencontainers.image.url=https://open-source.adam-rms.com
LABEL org.opencontainers.image.vendor="Bithell Studios Ltd."
LABEL org.opencontainers.image.description="AdamRMS is a free, open source advanced Rental Management System for Theatre, AV & Broadcast. This image is a PHP Apache2 docker container, which exposes AdamRMS on port 80."
LABEL org.opencontainers.image.licenses=AGPL-3.0

# Install PHP extensions
RUN apt-get update && apt-get install -y \
    libicu-dev \ 
    libzip-dev \
    libpng-dev \
    libonig-dev \
    && rm -rf /var/lib/apt/lists/* \
    && docker-php-ext-install -j$(nproc) gd pdo pdo_mysql mysqli intl zip mbstring opcache

# Start from PHP's recommended production settings, then add our own (upload limits, OPcache and so on)
RUN mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"
COPY ./docker/php.ini "$PHP_INI_DIR/conf.d/zz-adamrms.ini"

# Apache settings
COPY ./docker/apache.conf /etc/apache2/conf-enabled/zz-adamrms.conf

# Set document root
RUN sed -ri -e 's!/var/www/html!/var/www/html/src!g' /etc/apache2/sites-available/*.conf

# Copy the app dependencies from the previous install stage.
COPY --from=deps app/vendor/ /var/www/html/vendor
# Copy the app files from the app directory.
COPY ./src /var/www/html/src

# Copy the database related files
COPY ./db /var/www/html/db
COPY ./phinx.php /var/www/html
COPY ./migrate.sh /var/www/html
RUN chmod +x /var/www/html/migrate.sh

# Command line tools, such as bin/file-storage.php
COPY ./bin /var/www/html/bin

# Where the Local file storage driver keeps uploaded files by default. Mount a volume here so they outlive the container.
RUN mkdir -p /var/www/html/storage && chown www-data:www-data /var/www/html/storage
VOLUME /var/www/html/storage

# Switch to the base image non-privileged user that the app will run under.
USER www-data

# Healthy once Apache and PHP answer and the database can be reached. Before first-run setup is finished the setup
# form is served instead of "OK", which still counts as healthy. A failed database connection is answered with a
# 200 (src/common/head.php), so its message is checked for too.
HEALTHCHECK --interval=30s --timeout=10s --start-period=120s --retries=3 \
    CMD ["php", "-r", "$r = @file_get_contents('http://127.0.0.1/api/onlineCheck.php'); exit($r !== false && !str_starts_with($r, 'Could not connect to database') ? 0 : 1);"]

SHELL ["sh"]
ENTRYPOINT ["/var/www/html/migrate.sh"]
