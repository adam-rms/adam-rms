---
sidebar_position: 10
title: Sentry
---

[Sentry](https://sentry.io/welcome/) can be used to log errors that may occur from AdamRMS, which can often help to establish configuration and application issues. Follow the guidance on the sentry site to generate api keys, then put the DSN in the [configuration menu](./configuration-reference.md#error-handling), or give it as the `CONFIG_ERRORS_PROVIDERS_SENTRY` environment variable (the older name `bCMS__SENTRYLOGIN` still works). Errors are not sent to Sentry while `DEV_MODE` is `true`.

:::info
Support for self-hosted deployments of AdamRMS is through [GitHub issues](https://github.com/adam-rms/adam-rms/issues/new/choose) **only**
:::
