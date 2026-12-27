# AdamRMS installers

Everything needed to install AdamRMS somewhere: one folder per platform. Each has a guide on the website, which shows the same file you see here.

**Start at the [self-hosting guide](https://open-source.adam-rms.com/docs/v1/hosting/intro)** to choose one.

| Folder | For | Guide |
|---|---|---|
| [`install.sh`](install.sh) | Any Linux server: installs Docker, AdamRMS, MySQL and HTTPS | [Install script](https://open-source.adam-rms.com/docs/v1/hosting/install/script) |
| [`docker-compose/`](docker-compose) | Anything that runs Docker Compose. The install script uses these files, and they include backup and restore scripts | [Docker Compose](https://open-source.adam-rms.com/docs/v1/hosting/install/docker-compose) |
| [`cloud-init/`](cloud-init) | A new cloud server that installs itself (DigitalOcean, Hetzner, AWS, Vultr...) | [Cloud servers](https://open-source.adam-rms.com/docs/v1/hosting/platforms/cloud-server) |
| [`synology/`](synology) | Synology Container Manager | [Synology](https://open-source.adam-rms.com/docs/v1/hosting/platforms/synology) |
| [`qnap/`](qnap) | QNAP Container Station | [QNAP](https://open-source.adam-rms.com/docs/v1/hosting/platforms/qnap) |
| [`truenas/`](truenas) | TrueNAS (Install via YAML) | [TrueNAS](https://open-source.adam-rms.com/docs/v1/hosting/platforms/truenas) |
| [`unraid/`](unraid) | Unraid Docker template | [Unraid](https://open-source.adam-rms.com/docs/v1/hosting/platforms/unraid) |
| [`casaos/`](casaos) | CasaOS and ZimaOS custom app | [CasaOS](https://open-source.adam-rms.com/docs/v1/hosting/platforms/casaos) |
| [`coolify/`](coolify) | Coolify Docker Compose service | [Coolify](https://open-source.adam-rms.com/docs/v1/hosting/platforms/coolify) |
| [`dokploy/`](dokploy) | Dokploy Compose service and template | [Dokploy](https://open-source.adam-rms.com/docs/v1/hosting/platforms/dokploy) |
| [`caprover/`](caprover) | CapRover one-click app | [CapRover](https://open-source.adam-rms.com/docs/v1/hosting/platforms/caprover) |
| [`digitalocean/`](digitalocean) | DigitalOcean App Platform spec | [DigitalOcean](https://open-source.adam-rms.com/docs/v1/hosting/platforms/digitalocean) |
| [`render/`](render) | Render Blueprint | [Render](https://open-source.adam-rms.com/docs/v1/hosting/platforms/render) |
| [`helm/adamrms/`](helm/adamrms) | Kubernetes Helm chart | [Kubernetes](https://open-source.adam-rms.com/docs/v1/hosting/platforms/kubernetes) |

Portainer and Railway have guides but no file of their own: Portainer deploys `docker-compose/` straight from this repository, and Railway is set up in its dashboard.

## What every installer sets up

- **AdamRMS**, from the image `ghcr.io/adam-rms/adam-rms`, which listens on port 80 over plain `http`
- **MySQL 8.4**, with its data on a volume
- **File storage**: a volume mounted at `/var/www/html/storage` with `CONFIG_FILES_STORAGE_DRIVER=Local`, or S3-compatible storage on hosted platforms that have no suitable disk
- **`CONFIG_ROOTURL`**, the exact address AdamRMS is opened at, wherever the platform knows it. Where it doesn't (a NAS, for instance), it is left out and AdamRMS asks for it the first time it is opened

## Testing

```sh
deploy/tests/validate.sh                      # every file is valid: needs docker, shellcheck, helm and PyYAML
deploy/tests/smoke.sh http://localhost:8080   # a running install works: completes set-up, logs in, loads a page
```

The [Installers workflow](../.github/workflows/installers.yml) runs both on every pull request that touches this folder or the image: it validates every file, then runs `install.sh` against the image built from the branch, with HTTPS, and checks AdamRMS works before and after a backup, a restore and an upgrade.

What that can't cover is each platform's own interface. The guides mark an installer as **not yet confirmed** until someone has run it on the real thing.

## Adding an installer

1. Add a folder here named after the platform, holding the file its users paste, import or deploy. Start from the nearest existing one, and keep to what every installer sets up, above.
2. Say at the top of the file what it is, how to use it, and where its guide is.
3. Add a guide at `website/docs/hosting/platforms/<platform>.md`. Show the file with the `RepoFile` component, as the other guides do, so that the guide can never differ from the file. Add it to the tables in `website/docs/hosting/intro.md` and above.
4. If it is a Compose file, call it `docker-compose.yml` and `deploy/tests/validate.sh` checks it. Otherwise add it to the list in that script.
5. If you haven't run it on the platform itself, say so in the guide with the "Not yet confirmed" note.

Some platforms keep their own catalogue of apps (Coolify, Dokploy, CapRover, Unraid's Community Applications, CasaOS's app store). The files here are laid out as those catalogues expect, so that they can be proposed to each one.
