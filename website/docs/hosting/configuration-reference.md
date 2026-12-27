---
sidebar_position: 5
title: "Configuration Reference"
---

# Configuration Reference

AdamRMS includes a system-wide configuration panel that controls how your installation behaves. These settings are managed by server/platform administrators and affect all businesses and users on the installation.

Every setting can be given in two ways: on the configuration page, which saves it in the database, or with an environment variable (for example in your `docker-compose.yml`). **An environment variable always wins.** A setting whose variable is set uses that value, shows as locked on the configuration page, and can only be changed by changing the variable. A setting with neither uses its default. See [Environment variables](#environment-variables) for the names.

| Where a setting is given | Used when | Changed by |
|--------------------------|-----------|------------|
| Environment variable | Always, if it is set and valid | Editing the variable and restarting AdamRMS |
| Configuration page (saved in the database) | The variable isn't set | Saving the configuration page |
| Default | Neither of the above | -- |

New to AdamRMS? Read [First-run setup](#first-run-setup). Upgrading? Read [Upgrading from earlier versions](#upgrading-from-earlier-versions).

The configuration page is accessible to server/platform administrators with the `CONFIG:SET` server permission via the server administration panel.

You can find the configuration menu by clicking **Configuration** at the bottom of the menu on the left of the screen.

![Commands](/img/hosting-docs/finding-the-config-menu.png)

:::info
Can't find the configuration menu? If the menu does not appear, your account does not have the correct permissions to access it -- you must set your account as a server administrator.
Login to AdamRMS using the default super admin account (username `username` and the password `password!` -- make sure to change this) -- this account can access the configuration menu.
:::

---

## General

General settings control the core behaviour of your AdamRMS installation.

| Setting | Key | Type | Default | Required | Description |
|---------|-----|------|---------|----------|-------------|
| Root URL | `ROOTURL` | URL | Auto-detected from host | Yes | The URL of the site used as the point of reference for all links and emails. This is probably `https://yourdomain.com` or `https://yourdomain.com/adamrms`. Must not end in a trailing slash. |
| Timezone | `TIMEZONE` | Select | `Europe/London` | Yes | The timezone to use for AdamRMS. All standard IANA timezones are available. |

:::note
The **Root URL** is critically important. If it is misconfigured, it will prevent you from logging in. Double-check this value after any domain or proxy changes.
:::

| Setting | Validation | Max Length | Min Length | Environment variable |
|---------|-----------|------------|------------|--------------|
| Root URL | Must be a valid URL | 255 | 10 | `CONFIG_ROOTURL` |
| Timezone | Must be a valid IANA timezone | 1000 | 1 | `CONFIG_TIMEZONE` |

---

## Email

Email settings control whether and how AdamRMS sends emails to users. When email is enabled, users will also be required to verify their email addresses on signup.

:::tip
You will need to configure an email provider before enabling email sending. AdamRMS supports SMTP, Sendgrid, Mailgun, Postmark and Cloudflare. For more information on setting up email for a self-hosted installation, see the [email setup documentation](./email.md).
:::

### Core Email Settings

| Setting | Key | Type | Default | Required | Description |
|---------|-----|------|---------|----------|-------------|
| Email sending | `EMAILS_ENABLED` | Select | `Disabled` | No | Whether AdamRMS should send emails to users. If enabled, a provider must be configured below. |
| Email provider | `EMAILS_PROVIDER` | Select | `SMTP` | No | Which provider AdamRMS should use to send emails. Options: `Sendgrid`, `Mailgun`, `Postmark`, `SMTP`, `Cloudflare`. Ignored if email sending is disabled. |
| From email address | `EMAILS_FROMEMAIL` | Email | `adamrms@example.com` | No | The email address to send emails from. Must be a valid email address. |
| Email Service API key | `EMAILS_PROVIDERS_APIKEY` | Secret | -- | No | The API key to use if Sendgrid, Mailgun, or Postmark is selected as the provider. |
| Email Footer | `EMAILS_FOOTER` | Text | AdamRMS default footer | No | Footer text appended to all outgoing emails. |

| Setting | Environment variable |
|---------|--------------|
| Email sending | `CONFIG_EMAILS_ENABLED` |
| Email provider | `CONFIG_EMAILS_PROVIDER` |
| From email address | `CONFIG_EMAILS_FROMEMAIL` |
| Email Service API key | `CONFIG_EMAILS_PROVIDERS_APIKEY` |
| Email Footer | `CONFIG_EMAILS_FOOTER` |

### Mailgun Settings

| Setting | Key | Type | Default | Required | Description |
|---------|-----|------|---------|----------|-------------|
| Mailgun Server Location | `EMAILS_PROVIDERS_MAILGUN_LOCATION` | Select | -- | No | Whether to use US or EU Mailgun servers. Only relevant if Mailgun is selected as the provider. Options: `US`, `EU`. |

### SMTP Settings

These settings are only used when `SMTP` is selected as the email provider.

| Setting | Key | Type | Default | Required | Description |
|---------|-----|------|---------|----------|-------------|
| SMTP server address | `EMAILS_SMTP_SERVER` | Text | `smtp.example.com` | No | The SMTP server hostname to send emails from. |
| SMTP server username | `EMAILS_SMTP_USERNAME` | Text | `user@example.com` | No | The username to connect to the SMTP server with. |
| SMTP server password | `EMAILS_SMTP_PASSWORD` | Secret | -- | No | The password to connect to the SMTP server with. |
| SMTP server port | `EMAILS_SMTP_PORT` | Number | `465` | No | The port to connect to the SMTP server on. |
| SMTP encryption type | `EMAILS_SMTP_ENCRYPTION` | Select | `SSL` | No | The encryption type to use when connecting to the SMTP server. Options: `None`, `SSL`, `TLS`. |

| Setting | Environment variable |
|---------|--------------|
| SMTP server address | `CONFIG_EMAILS_SMTP_SERVER` |
| SMTP server username | `CONFIG_EMAILS_SMTP_USERNAME` |
| SMTP server password | `CONFIG_EMAILS_SMTP_PASSWORD` |
| SMTP server port | `CONFIG_EMAILS_SMTP_PORT` |
| SMTP encryption type | `CONFIG_EMAILS_SMTP_ENCRYPTION` |

:::tip
For most SMTP providers, `SSL` on port `465` is the recommended configuration. If your provider requires STARTTLS, select `TLS` and use port `587`.
:::

---

## Error Handling

Settings for error tracking and reporting.

| Setting | Key | Type | Default | Required | Description |
|---------|-----|------|---------|----------|-------------|
| Sentry.io API key | `ERRORS_PROVIDERS_SENTRY` | Secret | -- | No | The Sentry.io API key for sending error logs. This is normally only used if you are developing AdamRMS. |

| Setting | Environment variable |
|---------|--------------|
| Sentry.io API key | `CONFIG_ERRORS_PROVIDERS_SENTRY` |

---

## Security & Login

Settings that control user signup and authentication security.

| Setting | Key | Type | Default | Required | Description |
|---------|-----|------|---------|----------|-------------|
| User Signup | `AUTH_SIGNUP_ENABLED` | Select | `Enabled` | Yes | Whether new users can create an account. Disabling this means new users cannot sign up themselves. Options: `Enabled`, `Disabled`. |
| JWT Key | `AUTH_JWTKey` | Secret | Auto-generated (64 characters) | Yes | The key used for signing JWTs. Must be exactly 64 uppercase alphanumeric characters. One is generated automatically when the database is first set up, so you don't normally need to set it. |
| Next password hashing algorithm | `AUTH_NEXTHASH` | Select | `sha256` | No | The hashing algorithm to use for new passwords. Options: `sha256`, `sha512`. Changing this will not require users to change their passwords; the new algorithm is applied the next time a user changes their password. |
| Content Security Policy | `CSP_ENABLED` | Select | `Disabled` | No | Whether to send a `Content-Security-Policy` header with every page response. Enabling this improves security. Your file storage endpoints are allowed automatically; anything else your pages load from another site must be listed in the extra sources setting. Options: `Enabled`, `Disabled`. |
| Content Security Policy extra sources | `CSP_EXTRA_SOURCES` | Text | -- | No | Extra sites that pages may load scripts, styles, fonts, images and frames from and connect to when the Content Security Policy is enabled, separated by spaces. For example: `https://analytics.example.com https://*.example.org`. Max 400 characters. |

:::note
**Changing the JWT Key will invalidate all existing user sessions.** Users will need to log in again. Only change this if you have a specific reason to do so, such as a suspected security compromise.
:::

:::tip
When the Content Security Policy is enabled, browsers may only load from this installation, the CDNs AdamRMS itself uses (`cdnjs.cloudflare.com`, Google Fonts), YouTube (for training modules) and your file storage. The storage addresses are worked out from the **File Storage** settings (the browser endpoint, with and without the bucket name in front, the CDN endpoint if enabled and the Cloudflare image transform domain), so MinIO, Backblaze B2, Cloudflare R2 and other S3-compatible providers work without extra setup.

If you add something that loads from another site, such as a tracker in **Analytics Tracking Links**, list that site in **Content Security Policy extra sources**. Each entry is a host, optionally with a scheme, a leading `*.` and a port; paths aren't accepted.
:::

| Setting | Validation | Environment variable |
|---------|-----------|--------------|
| User Signup | Must be `Enabled` or `Disabled` | `CONFIG_AUTH_SIGNUP_ENABLED` |
| JWT Key | Exactly 64 characters, uppercase letters and digits only (`A-Z`, `0-9`) | `CONFIG_AUTH_JWTKey` |
| Next password hashing algorithm | Must be `sha256` or `sha512` | `CONFIG_AUTH_NEXTHASH` |
| Content Security Policy | Must be `Enabled` or `Disabled` | `CONFIG_CSP_ENABLED` |
| Content Security Policy extra sources | Each entry must be a site address such as `https://example.com` or `https://*.example.com` | `CONFIG_CSP_EXTRA_SOURCES` |

---

## Authentication

Settings for configuring third-party OAuth authentication providers. These allow users to log in with their Google or Microsoft accounts.

### Google Authentication

| Setting | Key | Type | Default | Required | Description |
|---------|-----|------|---------|----------|-------------|
| Google Auth Key | `AUTH_PROVIDERS_GOOGLE_KEYS_ID` | Text | -- | No | The ID key for Google authentication. |
| Google Auth Secret | `AUTH_PROVIDERS_GOOGLE_KEYS_SECRET` | Secret | -- | No | The secret key for Google authentication. |
| Google Auth Scope | `AUTH_PROVIDERS_GOOGLE_SCOPE` | Text | `https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email` | No | The OAuth scope for Google authentication. You would only usually change this if you are developing AdamRMS. |

:::note
When configuring Google authentication, set the redirect URIs in the Google Cloud Console to:
- `https://YOURROOTURL/login/oauth/google.php`
- `https://YOURROOTURL/api/account/oauth-link/google.php`

Replace `YOURROOTURL` with the value of your Root URL setting.
:::

### Microsoft Authentication

| Setting | Key | Type | Default | Required | Description |
|---------|-----|------|---------|----------|-------------|
| Microsoft Auth App ID | `AUTH_PROVIDERS_MICROSOFT_APP_ID` | Text | -- | No | The App ID key for Microsoft authentication. |
| Microsoft Auth Secret | `AUTH_PROVIDERS_MICROSOFT_KEYS_SECRET` | Secret | -- | No | The secret key for Microsoft authentication. |

:::note
When configuring Microsoft authentication, set the redirect URIs in the Azure Portal to:
- `https://YOURROOTURL/login/oauth/microsoft.php`
- `https://YOURROOTURL/api/account/oauth-link/microsoft.php`

Replace `YOURROOTURL` with the value of your Root URL setting.
:::

---

## Customisation

Settings to customise the appearance and branding of your AdamRMS installation.

| Setting | Key | Type | Default | Required | Description |
|---------|-----|------|---------|----------|-------------|
| Whitelabel project name override | `PROJECT_NAME` | Text | `AdamRMS` | No | What you call AdamRMS within your organisation. Must contain only letters, numbers, spaces, and underscores (2--20 characters). |
| User guide URL | `LINKS_USERGUIDEURL` | URL | `https://open-source.adam-rms.com/docs/v1/user-guide/` | No | The URL of the user guide, linked to from the help buttons throughout the interface. |
| Support URL | `LINKS_SUPPORTURL` | URL | `https://open-source.adam-rms.com/support/` | No | The URL for links to the support page. |
| Terms of service URL | `LINKS_TERMSOFSERVICEURL` | URL | -- | No | The URL to the terms of service page, linked from the login page. If not set, the link will not be shown. |
| Analytics Tracking Links | `FOOTER_ANALYTICS` | Text | -- | No | Code to insert into the footer of all pages, such as a Google Analytics tracking snippet. |
| Days to keep page view history | `ANALYTICS_RETENTION_DAYS` | Number | `90` | No | Every page view and API call is recorded for the server analytics pages. Records older than this many days are deleted automatically, a few thousand at a time. Set to `0` to keep them forever. An installation that already had older history when it was upgraded keeps everything (`0`) until you set this. |

| Setting | Environment variable |
|---------|--------------|
| Whitelabel project name override | `CONFIG_PROJECT_NAME` |
| User guide URL | `CONFIG_LINKS_USERGUIDEURL` |
| Support URL | `CONFIG_LINKS_SUPPORTURL` |
| Terms of service URL | `CONFIG_LINKS_TERMSOFSERVICEURL` |
| Analytics Tracking Links | `CONFIG_FOOTER_ANALYTICS` |
| Days to keep page view history | `CONFIG_ANALYTICS_RETENTION_DAYS` |

:::tip
If you are running AdamRMS as a white-label product for your organisation, set the **Whitelabel project name override** to your preferred name. This name will appear throughout the interface in place of "AdamRMS".
:::

---

## File Storage

AdamRMS keeps uploaded files such as asset images and project documents either in a folder on the server (the Local driver) or in AWS S3 (or S3-compatible storage). These settings must be configured before users can upload files. See [File & Image Storage](./s3-storage.md) for how to set up each.

### Core Storage Settings

| Setting | Key | Type | Default | Required | Description |
|---------|-----|------|---------|----------|-------------|
| File storage enabled | `FILES_ENABLED` | Select | `Disabled` | No | Whether file storage is enabled. If disabled, users will not be able to upload files. Options: `Enabled`, `Disabled`. |
| File storage driver | `FILES_STORAGE_DRIVER` | Select | `S3` | No | Where new uploads are kept: in an S3-compatible bucket, or in a folder on the server. Changing it only affects new uploads; existing files can be moved with `bin/file-storage.php`. Options: `S3`, `Local`. |
| Local file storage folder | `FILES_LOCAL_PATH` | Text | `storage` in the AdamRMS folder | No | For the Local driver: the absolute path of the folder to keep files in. Must be writable by the web server, and should be outside the web root. In Docker (`/var/www/html/storage`), mount a volume here. |
| AWS Server Key | `AWS_S3_KEY` | Text | -- | No | The AWS (or S3-compatible) access key. |
| AWS Server Secret Key | `AWS_S3_SECRET` | Secret | -- | No | The AWS (or S3-compatible) secret key. |
| AWS S3 Bucket Name | `AWS_S3_BUCKET` | Text | -- | No | The name of the S3 bucket to store files in. |
| AWS S3 Bucket Region | `AWS_S3_REGION` | Text | `us-east-1` | No | The AWS region of the S3 bucket. |

| Setting | Environment variable |
|---------|--------------|
| File storage enabled | `CONFIG_FILES_ENABLED` |
| File storage driver | `CONFIG_FILES_STORAGE_DRIVER` |
| Local file storage folder | `CONFIG_FILES_LOCAL_PATH` |
| AWS Server Key | `CONFIG_AWS_S3_KEY` |
| AWS Server Secret Key | `CONFIG_AWS_S3_SECRET` |
| AWS S3 Bucket Name | `CONFIG_AWS_S3_BUCKET` |
| AWS S3 Bucket Region | `CONFIG_AWS_S3_REGION` |

### Endpoint Settings

| Setting | Key | Type | Default | Required | Description |
|---------|-----|------|---------|----------|-------------|
| AWS S3 Bucket Browser Endpoint | `AWS_S3_BROWSER_ENDPOINT` | Text | `https://s3.us-east-1.amazonaws.com` | No | The S3 endpoint accessible over the internet for user browsers to upload files. |
| AWS S3 Bucket Server Endpoint | `AWS_S3_SERVER_ENDPOINT` | Text | `https://s3.us-east-1.amazonaws.com` | No | The S3 endpoint for the server to use for uploads. Almost always the same as the browser endpoint, except in specific circumstances such as Docker networking. |
| Path-style requests | `AWS_S3_ENDPOINT_PATHSTYLE` | Select | `Disabled` | No | Whether path-style requests should be sent to the upload endpoint. Should be disabled for almost all providers. Options: `Enabled`, `Disabled`. |

| Setting | Environment variable |
|---------|--------------|
| AWS S3 Bucket Browser Endpoint | `CONFIG_AWS_S3_BROWSER_ENDPOINT` |
| AWS S3 Bucket Server Endpoint | `CONFIG_AWS_S3_SERVER_ENDPOINT` |
| Path-style requests | `CONFIG_AWS_S3_ENDPOINT_PATHSTYLE` |

### CloudFront CDN Settings

These settings configure an optional AWS CloudFront distribution for serving files. CloudFront is not required but can improve performance for users in different regions.

| Setting | Key | Type | Default | Required | Description |
|---------|-----|------|---------|----------|-------------|
| AWS CloudFront Enabled | `AWS_CLOUDFRONT_ENABLED` | Select | `Disabled` | No | Whether AWS CloudFront is enabled for file delivery. Options: `Enabled`, `Disabled`. |
| AWS CloudFront Private Key | `AWS_CLOUDFRONT_PRIVATEKEY` | Secret | -- | No | The CloudFront private key for signed URLs. |
| AWS CloudFront Key Pair ID | `AWS_CLOUDFRONT_KEYPAIRID` | Text | -- | No | The CloudFront key pair ID. |
| AWS S3 CDN Endpoint | `AWS_CLOUDFRONT_ENDPOINT` | Text | -- | No | The CDN endpoint URL that users will access files from. This may be a CloudFront distribution URL or an alternative CDN. |

| Setting | Environment variable |
|---------|--------------|
| AWS CloudFront Enabled | `CONFIG_AWS_CLOUDFRONT_ENABLED` |
| AWS CloudFront Private Key | `CONFIG_AWS_CLOUDFRONT_PRIVATEKEY` |
| AWS CloudFront Key Pair ID | `CONFIG_AWS_CLOUDFRONT_KEYPAIRID` |
| AWS S3 CDN Endpoint | `CONFIG_AWS_CLOUDFRONT_ENDPOINT` |

### Cloudflare Image Transformation

This optional setting enables [Cloudflare Image Transformations](https://developers.cloudflare.com/images/transform-images/) for image files. When configured, image URLs are routed through Cloudflare's image transformation pipeline for automatic optimisation and caching. Non-image files are not affected.

| Setting | Key | Type | Default | Required | Description |
|---------|-----|------|---------|----------|-------------|
| Cloudflare Image Transformation Domain | `CLOUDFLARE_IMAGE_TRANSFORM_DOMAIN` | Text | -- | No | The domain for Cloudflare Image Transformations (e.g. `https://cdn.yourdomain.com`). When set, image files (jpg, jpeg, png, gif, webp, avif, svg, bmp, tiff, tif, ico) are served via Cloudflare's image transformation pipeline. |

| Setting | Environment variable |
|---------|--------------|
| Cloudflare Image Transformation Domain | `CONFIG_CLOUDFLARE_IMAGE_TRANSFORM_DOMAIN` |

:::tip
If you are using an S3-compatible provider other than AWS (such as MinIO, DigitalOcean Spaces, or Backblaze B2), you may need to enable **path-style requests** and adjust the endpoint URLs accordingly.
:::

---

## Businesses

These settings control how new instances (businesses) are created.

| Setting | Key | Type | Default | Required | Description |
|---------|-----|------|---------|----------|-------------|
| Allow all users to create new instances | `NEW_INSTANCE_ENABLED` | Select | `Enabled` | No | Whether users can create new instances themselves, or whether this must be done by an administrator. Options: `Enabled`, `Disabled`. |
| Suspend new instances by default | `NEW_INSTANCE_SUSPENDED` | Select | `Do not suspend` | No | Whether newly created instances should be suspended by default. Useful for requiring a server administrator's approval before use: they enable each new instance from **Server > Businesses**. Options: `Do not suspend`, `Suspended`. |
| Suspension reason for new instances | `NEW_INSTANCE_SUSPENDED_REASON` | Text | `until a server administrator has approved it.` | No | The reason shown to users when their new instance is suspended. Use this to explain what they need to do to get their instance activated. Max 180 characters. |

:::note
If you enable **Suspend new instances by default**, make sure you also set the suspension reason so that users understand why their new instance is suspended and who to ask.
:::

---

## Telemetry

Telemetry settings control what information is sent to the Bithell Studios telemetry server. Telemetry helps the development team understand how AdamRMS is being used. It is sent when someone logs in, at most once a day, and a telemetry server that can't be reached doesn't stop the login. For more details, see the [telemetry privacy policy](https://telemetry.bithell.studio/privacy-and-security).

| Setting | Key | Type | Default | Required | Description |
|---------|-----|------|---------|----------|-------------|
| Reduce Telemetry collected | `TELEMETRY_MODE` | Select | `Standard` | No | The level of telemetry collected. When set to `Limited`, this reduces the information sent to the telemetry server (e.g. number of assets). Options: `Standard`, `Limited`. |
| Show this installation URL in list of installations | `TELEMETRY_SHOW_URL` | Select | `Enabled` | No | Whether the URL of this installation is shown publicly in the list of installations on the telemetry server. The installation is still counted in statistics even if disabled. Options: `Enabled`, `Disabled`. |
| Telemetry Installation Notes | `TELEMETRY_NOTES` | Text | -- | No | A note shown on the public telemetry dashboard to associate with this installation (e.g. the name of the main business). Only shown publicly if "Show URL" is enabled. Max 255 characters. |
| Telemetry NanoID | `TELEMETRY_NANOID` | Text | Auto-generated (21 characters) | Yes | A unique identifier for this installation on the telemetry server. Changing this will create a new entry on the telemetry server. Must be exactly 21 characters. |

:::note
The **Telemetry NanoID** is generated automatically when the database is first set up, as is the **JWT Key**. You should not normally need to change it. If you do change it, the telemetry server will treat this as a new installation.
:::

---

## First-run setup

A new installation needs three things before anyone can log in. Two of them are made for you:

| Setting | Where it comes from on a new installation |
|---------|-------------------------------------------|
| JWT Key (`AUTH_JWTKey`) | Generated when the database is first set up (by a database migration, which the Docker image runs each time it starts). It is 64 random characters from a secure random source, and is stored in the database. |
| Telemetry NanoID (`TELEMETRY_NANOID`) | Generated at the same time, in the same way. |
| Root URL (`ROOTURL`) | **You provide it**, as `CONFIG_ROOTURL`. |

**With `CONFIG_ROOTURL` set** (as in every example in this guide), there is nothing else to do: open your address and log in with the username `username` and the password `password!`, then change that password.

**Without `CONFIG_ROOTURL`**, the first person to open the site sees a "Welcome to AdamRMS" setup form asking for the Root URL, the timezone and whether people may sign up. Until it is submitted nobody can log in, and *anyone* who can reach the site can submit it, so don't leave a new installation exposed in this state. The form only saves required settings that don't have a value yet: it can't be used to change the JWT Key, or anything else, on an installation that is already set up.

The setup form also appears if a required setting later loses its value, for example if the `config` table is emptied. Restoring the value, or setting its environment variable, removes it again.

### The JWT Key

The JWT Key signs the tokens that keep people logged in, including in the mobile app. You don't normally need to set or see it.

- To use your own key, set `CONFIG_AUTH_JWTKey` (or `CONFIG_AUTH_JWTKey_FILE`) to exactly 64 characters of `A-Z` and `0-9`. It then replaces the generated one.
- If you run more than one copy of AdamRMS against the same database, they share the key in the database automatically. If you set the key with an environment variable, give every copy the same value.
- Changing the key, by either route, logs everyone out. Do this if you think the key has been seen by someone it shouldn't have been.
- The key is never shown on the configuration page. Leave its box empty to keep the current key.
- Installations upgraded from an earlier version keep the key they already have.

---

## Environment variables

Every setting on this page has an environment variable: `CONFIG_` followed by the setting's key, exactly as written in the tables above (for example `CONFIG_ROOTURL` or `CONFIG_EMAILS_SMTP_PASSWORD`).

- **The environment wins.** If the variable is set, its value is used whatever has been saved on the configuration page, and the setting can't be changed there. This means a wrong value (such as a Root URL that stops you logging in) can always be put right from the environment. Remove the variable to go back to the saved value, or the default.
- **An empty variable counts as not set.**
- **Values are checked** in the same way as values typed into the configuration page. A value that can't be used is ignored, and reported at the top of the configuration page and in the container's log when it starts. So is a variable starting `CONFIG_` that doesn't match any setting, which is usually a typing mistake. You can run the check yourself with `docker exec -it adamrms php bin/config.php check`.
- **Options are written as shown on the configuration page**, such as `Enabled` and `Disabled` (not `true` and `false`).
- **Secrets can be kept in files.** Add `_FILE` to any variable's name and give the path of a file holding the value, such as `CONFIG_EMAILS_SMTP_PASSWORD_FILE=/run/secrets/smtp_password`. This works with [Docker secrets](https://docs.docker.com/compose/how-tos/use-secrets/).

:::tip
Set `CONFIG_ROOTURL` on a new install and there is no setup form to fill in: AdamRMS goes straight to the login page. Without it, the first person to open the site is asked for the Root URL, so don't leave a new install reachable by others until you have done that.
:::

### Example

```yaml
services:
  adamrms:
    image: ghcr.io/adam-rms/adam-rms:latest
    environment:
      - CONFIG_ROOTURL=https://rms.example.com
      - CONFIG_TIMEZONE=Europe/London
      - CONFIG_EMAILS_ENABLED=Enabled
      - CONFIG_EMAILS_PROVIDER=SMTP
      - CONFIG_EMAILS_FROMEMAIL=rms@example.com
      - CONFIG_EMAILS_SMTP_SERVER=smtp.example.com
      - CONFIG_EMAILS_SMTP_PORT=465
      - CONFIG_EMAILS_SMTP_USERNAME=rms@example.com
      # The password is read from a Docker secret rather than written here
      - CONFIG_EMAILS_SMTP_PASSWORD_FILE=/run/secrets/smtp_password
      # ...and the DB_ variables
    secrets:
      - smtp_password
secrets:
  smtp_password:
    file: ./smtp_password.txt
```

The file must be readable by the user AdamRMS runs as (`www-data` in the Docker image). Space and line breaks at the start and end of the file are ignored.

You don't have to use environment variables for anything except the database details: it is fine to set `CONFIG_ROOTURL` and do the rest on the configuration page. Use variables for settings you want to keep with your deployment, and the page for those you want to change without a restart.

### Checking your configuration

The Docker image checks the environment each time it starts, and writes what it finds to the container's log (`docker logs adamrms`). It names the settings that variables are setting, never their values:

```
AdamRMS - ROOTURL is set by CONFIG_ROOTURL
AdamRMS - EMAILS_SMTP_PASSWORD is set by CONFIG_EMAILS_SMTP_PASSWORD_FILE
AdamRMS - WARNING: CONFIG_EMAILS_ENABLED is set, but its value can't be used and has been ignored: Invalid option selected
AdamRMS - WARNING: CONFIG_ROOT_URL is set, but there is no setting with that name
```

A warning never stops AdamRMS from starting: the setting falls back to its saved value or default. The same warnings are shown at the top of the configuration page. Run the check at any time with:

```sh
docker exec -it adamrms php bin/config.php check
```

Without Docker, run `php8.3 bin/config.php check` from the AdamRMS folder with the same environment as the web server (see the [bare metal guide](./bare-metal.md)). It exits with `1` if there are warnings.

The one setting that is used even when its check fails is `CONFIG_FILES_LOCAL_PATH`. A folder that can't be written to is still reported, but AdamRMS won't quietly switch to a different folder, as that would hide the files already stored.

### Troubleshooting

| Problem | What to do |
|---------|------------|
| A setting is greyed out on the configuration page | It is set by the environment variable named under it. Change the variable and restart AdamRMS, or remove the variable to edit the setting on the page. |
| "A different value saved here earlier is being ignored" | A value was saved on the page before the variable was set. The variable wins. Nothing needs doing unless the variable is the one that is wrong. |
| I changed a variable and nothing happened | Restart the container (with PHP-FPM, the variable must be in the pool file and PHP-FPM restarted). Then run the check above: a value that can't be used is ignored, and a misspelt name matches no setting. |
| I can't log in after changing the Root URL | Set `CONFIG_ROOTURL` to the exact address people use, including `https://`, and restart. It overrides whatever is saved. |
| I want a setting to go back to its default | Remove its variable if it has one, then clear the box on the configuration page and save. Clearing a text setting that has a default (such as the email footer) saves it as blank instead, which means "none". |
| I need to clear a secret | Secrets can be replaced from the page but not blanked. Delete its row from the `config` table, or remove its variable. |

### Upgrading from earlier versions

Three things changed in the release that introduced this page's rules. **Back up your database before upgrading.**

1. **Environment variables now win.** Before, a variable was only used until a value was saved on the configuration page, and was then ignored without any sign. Variables left in your environment from when you first installed AdamRMS take effect again. Before upgrading, look at every `CONFIG_` variable you set (and `bCMS__SendGridAPIKEY` and `bCMS__SENTRYLOGIN`, if you use them) and make sure each holds the value you want, or remove it. The ones most likely to matter are `CONFIG_ROOTURL`, `CONFIG_AUTH_JWTKey` (a different key logs everyone out once) and `bCMS__SendGridAPIKEY` (if you have since moved to another email provider, whose key you saved on the page). After upgrading, the configuration page marks any setting where a variable is overriding a different saved value.
2. **Values are checked.** A variable holding a value the configuration page wouldn't accept, such as `CONFIG_EMAILS_ENABLED=true`, was already being ignored. It is now reported, so you may see warnings for mistakes that have been there for some time.
3. **More settings are treated as secrets.** The S3 secret key, the Google and Microsoft Auth secrets and the CloudFront private key are no longer shown on the configuration page. Your saved values are kept.

Nothing is removed from your database by this upgrade, and the older variable names below still work.

| Config Key | Environment Variable | Secret |
|-----------|---------------------|--------|
| `ROOTURL` | `CONFIG_ROOTURL` | |
| `TIMEZONE` | `CONFIG_TIMEZONE` | |
| `EMAILS_ENABLED` | `CONFIG_EMAILS_ENABLED` | |
| `EMAILS_PROVIDER` | `CONFIG_EMAILS_PROVIDER` | |
| `EMAILS_FROMEMAIL` | `CONFIG_EMAILS_FROMEMAIL` | |
| `EMAILS_PROVIDERS_APIKEY` | `CONFIG_EMAILS_PROVIDERS_APIKEY` | Yes |
| `EMAILS_PROVIDERS_MAILGUN_LOCATION` | `CONFIG_EMAILS_PROVIDERS_MAILGUN_LOCATION` | |
| `EMAILS_PROVIDERS_CLOUDFLARE_ACCOUNT_ID` | `CONFIG_EMAILS_PROVIDERS_CLOUDFLARE_ACCOUNT_ID` | |
| `EMAILS_SMTP_SERVER` | `CONFIG_EMAILS_SMTP_SERVER` | |
| `EMAILS_SMTP_USERNAME` | `CONFIG_EMAILS_SMTP_USERNAME` | |
| `EMAILS_SMTP_PASSWORD` | `CONFIG_EMAILS_SMTP_PASSWORD` | Yes |
| `EMAILS_SMTP_PORT` | `CONFIG_EMAILS_SMTP_PORT` | |
| `EMAILS_SMTP_ENCRYPTION` | `CONFIG_EMAILS_SMTP_ENCRYPTION` | |
| `EMAILS_FOOTER` | `CONFIG_EMAILS_FOOTER` | |
| `ERRORS_PROVIDERS_SENTRY` | `CONFIG_ERRORS_PROVIDERS_SENTRY` | Yes |
| `AUTH_SIGNUP_ENABLED` | `CONFIG_AUTH_SIGNUP_ENABLED` | |
| `AUTH_JWTKey` | `CONFIG_AUTH_JWTKey` | Yes |
| `AUTH_NEXTHASH` | `CONFIG_AUTH_NEXTHASH` | |
| `CSP_ENABLED` | `CONFIG_CSP_ENABLED` | |
| `CSP_EXTRA_SOURCES` | `CONFIG_CSP_EXTRA_SOURCES` | |
| `AUTH_PROVIDERS_GOOGLE_KEYS_ID` | `CONFIG_AUTH_PROVIDERS_GOOGLE_KEYS_ID` | |
| `AUTH_PROVIDERS_GOOGLE_KEYS_SECRET` | `CONFIG_AUTH_PROVIDERS_GOOGLE_KEYS_SECRET` | Yes |
| `AUTH_PROVIDERS_GOOGLE_SCOPE` | `CONFIG_AUTH_PROVIDERS_GOOGLE_SCOPE` | |
| `AUTH_PROVIDERS_MICROSOFT_APP_ID` | `CONFIG_AUTH_PROVIDERS_MICROSOFT_APP_ID` | |
| `AUTH_PROVIDERS_MICROSOFT_KEYS_SECRET` | `CONFIG_AUTH_PROVIDERS_MICROSOFT_KEYS_SECRET` | Yes |
| `PROJECT_NAME` | `CONFIG_PROJECT_NAME` | |
| `LINKS_USERGUIDEURL` | `CONFIG_LINKS_USERGUIDEURL` | |
| `LINKS_SUPPORTURL` | `CONFIG_LINKS_SUPPORTURL` | |
| `LINKS_TERMSOFSERVICEURL` | `CONFIG_LINKS_TERMSOFSERVICEURL` | |
| `FOOTER_ANALYTICS` | `CONFIG_FOOTER_ANALYTICS` | |
| `ANALYTICS_RETENTION_DAYS` | `CONFIG_ANALYTICS_RETENTION_DAYS` | |
| `FILES_ENABLED` | `CONFIG_FILES_ENABLED` | |
| `FILES_STORAGE_DRIVER` | `CONFIG_FILES_STORAGE_DRIVER` | |
| `FILES_LOCAL_PATH` | `CONFIG_FILES_LOCAL_PATH` | |
| `AWS_S3_KEY` | `CONFIG_AWS_S3_KEY` | |
| `AWS_S3_SECRET` | `CONFIG_AWS_S3_SECRET` | Yes |
| `AWS_S3_BUCKET` | `CONFIG_AWS_S3_BUCKET` | |
| `AWS_S3_BROWSER_ENDPOINT` | `CONFIG_AWS_S3_BROWSER_ENDPOINT` | |
| `AWS_S3_SERVER_ENDPOINT` | `CONFIG_AWS_S3_SERVER_ENDPOINT` | |
| `AWS_S3_ENDPOINT_PATHSTYLE` | `CONFIG_AWS_S3_ENDPOINT_PATHSTYLE` | |
| `AWS_S3_REGION` | `CONFIG_AWS_S3_REGION` | |
| `AWS_CLOUDFRONT_ENABLED` | `CONFIG_AWS_CLOUDFRONT_ENABLED` | |
| `AWS_CLOUDFRONT_PRIVATEKEY` | `CONFIG_AWS_CLOUDFRONT_PRIVATEKEY` | Yes |
| `AWS_CLOUDFRONT_KEYPAIRID` | `CONFIG_AWS_CLOUDFRONT_KEYPAIRID` | |
| `AWS_CLOUDFRONT_ENDPOINT` | `CONFIG_AWS_CLOUDFRONT_ENDPOINT` | |
| `CLOUDFLARE_IMAGE_TRANSFORM_DOMAIN` | `CONFIG_CLOUDFLARE_IMAGE_TRANSFORM_DOMAIN` | |
| `NEW_INSTANCE_ENABLED` | `CONFIG_NEW_INSTANCE_ENABLED` | |
| `NEW_INSTANCE_SUSPENDED` | `CONFIG_NEW_INSTANCE_SUSPENDED` | |
| `NEW_INSTANCE_SUSPENDED_REASON` | `CONFIG_NEW_INSTANCE_SUSPENDED_REASON` | |
| `TELEMETRY_MODE` | `CONFIG_TELEMETRY_MODE` | |
| `TELEMETRY_SHOW_URL` | `CONFIG_TELEMETRY_SHOW_URL` | |
| `TELEMETRY_NOTES` | `CONFIG_TELEMETRY_NOTES` | |
| `TELEMETRY_NANOID` | `CONFIG_TELEMETRY_NANOID` | |

Settings marked as secret are never shown on the configuration page: leave the box empty to keep the saved value.

### Older variable names

These names from earlier versions still work. If both the old and the new name are set, the new one is used.

| Older name | Now |
|-----------|-----|
| `CONFIG_EMAILS_FROM_EMAIL` | `CONFIG_EMAILS_FROMEMAIL` |
| `bCMS__SendGridAPIKEY` | `CONFIG_EMAILS_PROVIDERS_APIKEY` |
| `CONFIG_EMAILS_CLOUDFLARE_ACCOUNT_ID` | `CONFIG_EMAILS_PROVIDERS_CLOUDFLARE_ACCOUNT_ID` |
| `bCMS__SENTRYLOGIN` | `CONFIG_ERRORS_PROVIDERS_SENTRY` |
| `CONFIG_SIGNUP_ENABLED` | `CONFIG_AUTH_SIGNUP_ENABLED` |
