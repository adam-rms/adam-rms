---
sidebar_position: 4
title: After installing
---

AdamRMS is running. This page covers the first login, and the handful of things worth doing before you put real data in.

## 1. Log in and create your business

Open the address of your install. If AdamRMS shows a short set-up form first, check that the **Root URL** is exactly the address in your browser's address bar (including `https://` if you are using it), and press Save. The other suggested values are right.

Then log in:

- Username: `username`
- Password: `password!`

AdamRMS can hold several separate businesses on one install, so a new install starts with none, and the first page asks you to join one or create one. Fill in **Create new Business** with your business's name. The [User Guide](../user-guide/getting-started.md) covers setting the business up from there.

## 2. Change the password

:::warning
Everyone who has read this page knows that password. Change it straight away.
:::

Click the account's name, at the top of the menu on the left, to open its settings. Change the password, and change the name, username and email address to your own.

This account is the **server administrator**: it can see every business on the install, and the **Server Admin** section at the bottom of the menu, which includes the server's configuration.

## 3. Check the configuration

Click **Configuration**, under **Server Admin** at the bottom of the menu on the left. The [Configuration Reference](./configuration-reference.md) describes every setting. The ones to look at on day one:

| Setting | Why |
|---|---|
| **Root URL** | Must be the exact address people use. See [changing the address](#changing-the-address) below. |
| **Timezone** | Defaults to `Europe/London`. |
| **User Signup** | On by default, so anyone who can reach the login page can create an account. They can't see your business until they are added to it, but turn this off if your install is on the internet and you will invite people yourself. |
| **Email** | Off by default. AdamRMS uses email for password resets, invitations and notifications. Any SMTP mailbox works: see [Emails](./email.md). |
| **File storage** | The installers turn this on and keep files on the server. To use S3-compatible storage instead, see [File & Image Storage](./s3-storage.md). |

Sign-in with Google or Microsoft is covered in [Authentication Providers](./auth.md).

## 4. Set up backups

Everything in AdamRMS lives in two places, the database and the uploaded files, and both need backing up. Do this before you put real data in: see [Backups](./backups.md).

## 5. Know how to upgrade

New versions are released often, and each one can change the database. Read [Upgrading](./upgrading.md) once now, so that you know how to move between versions and how to choose when.

## Changing the address

AdamRMS only works at one exact address, its **Root URL**. Every link, script and redirect it produces starts with that address, so if it is wrong the pages load without styling and logging in sends you to the wrong place.

When the address changes, for example because you have added a domain name or turned on HTTPS:

- If your install files set `CONFIG_ROOTURL` (the `.env` file of a Docker Compose install, or the environment variables on a platform), change it there and restart AdamRMS. A setting given this way always wins, and **Root URL** shows as locked on the **Configuration** page.
- If they don't, open **Configuration** in AdamRMS and change **Root URL** there.

The address has no trailing slash: `https://rms.example.com`, not `https://rms.example.com/`.

If you can no longer log in to change it, see [Troubleshooting](./troubleshooting.md#the-pages-have-no-styling-or-logging-in-goes-to-the-wrong-address).
