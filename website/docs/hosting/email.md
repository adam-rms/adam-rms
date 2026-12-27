---
sidebar_position: 10
title: Emails
---

AdamRMS sends a variety of notifications through email and can send them through any SMTP server, or through the API of Sendgrid, Mailgun, Postmark or Cloudflare. You can enable emails and select which provider to use in your site's [configuration menu](./configuration-reference.md).

If there is a provider you'd like to use but isn't included here, please [create an issue](https://github.com/adam-rms/adam-rms/issues/new?assignees=&labels=enhancement&projects=&template=feature-request.yml&title=%5BFEATURE%5D+%3Ctitle%3E) in AdamRMS' GitHub!

## SMTP

SMTP is the default provider, and works with any mail server or relay you already have, including the SMTP relays of the providers below.

You will need an SMTP server that is accessible to AdamRMS. The domain name or ip address of the server should be provided in your installation's settings, alongside the port and optionally a username and password. If you don't provide a username and password, SMTP emails will be sent to your server without authentication

## Setting up email with environment variables

Every email setting can be given as an environment variable instead of on the configuration page, which keeps it with the rest of your deployment. A setting given this way is locked on the configuration page.

| Setting | Environment variable | Value |
|---------|----------------------|-------|
| Email sending | `CONFIG_EMAILS_ENABLED` | `Enabled` |
| Email provider | `CONFIG_EMAILS_PROVIDER` | `SMTP`, `Sendgrid`, `Mailgun`, `Postmark` or `Cloudflare` |
| From email address | `CONFIG_EMAILS_FROMEMAIL` | The address emails are sent from |
| SMTP server, port, username, password | `CONFIG_EMAILS_SMTP_SERVER`, `CONFIG_EMAILS_SMTP_PORT`, `CONFIG_EMAILS_SMTP_USERNAME`, `CONFIG_EMAILS_SMTP_PASSWORD` | For SMTP |
| SMTP encryption type | `CONFIG_EMAILS_SMTP_ENCRYPTION` | `SSL` (the default), `TLS` or `None` |
| Email Service API key | `CONFIG_EMAILS_PROVIDERS_APIKEY` | For Sendgrid, Mailgun, Postmark and Cloudflare |
| Mailgun Server Location | `CONFIG_EMAILS_PROVIDERS_MAILGUN_LOCATION` | `US` or `EU` |

To keep the password or API key out of your compose file, add `_FILE` to the variable's name and point it at a file, such as `CONFIG_EMAILS_SMTP_PASSWORD_FILE=/run/secrets/smtp_password`. There is a full example in the [Configuration Reference](./configuration-reference.md#example).

The older names `bCMS__SendGridAPIKEY` (for the API key, whichever provider it is for) and `CONFIG_EMAILS_FROM_EMAIL` still work.

## [Sendgrid](https://sendgrid.com/en-us)

For many deployments of AdamRMS the free tier provided by Sendgrid should be sufficient.

You will need to generate a [Sendgrid API Key](https://app.sendgrid.com/settings/api_keys) and store this in the [configuration menu](./configuration-reference.md) under API key.

You must also set from email to be the email address that these emails are sent from. This should be an address that is known to Sendgrid and has had [Domain Authentication](https://docs.sendgrid.com/ui/account-and-settings/how-to-set-up-domain-authentication) set up, otherwise your emails are likely to be blocked or send to spam.

## [Mailgun](https://www.mailgun.com/)

For most installations, the free tier of Mailgun will be sufficient for the number of emails sent by AdamRMS.

Mailgun operates in two regions, US and EU. You can select a region in AdamRMS, and you'll need to generate an API Key for that region - [US Region](https://app.mailgun.com/settings/api_security) or [EU Region](https://app.eu.mailgun.com/settings/api_security).

The from email address must be in the same domain as one set up in your regions domains, and they [require domain verification](https://documentation.mailgun.com/docs/mailgun/user-manual/domains/) before you can send emails.

## [Postmark](https://postmarkapp.com/)

The free tier of Postmark allows up to 100 emails a month, which should be sufficient for many AdamRMS installations

You'll need the `Server API` token for a `Transactional Stream` on the server of your choice - the default `My First Server` provides this automatically.

Postmark recommends setting up [domain signatures](https://account.postmarkapp.com/signature_domains), but will allow you to send some emails before setting this up.
