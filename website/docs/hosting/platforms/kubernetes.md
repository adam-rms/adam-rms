---
sidebar_position: 40
title: Kubernetes (Helm)
---

import RepoFile from "@site/src/components/RepoFile";
import valuesFile from "@site/../deploy/helm/adamrms/values.yaml?raw";

AdamRMS has a [Helm](https://helm.sh) chart, in the [`deploy/helm/adamrms`](https://github.com/adam-rms/adam-rms/tree/main/deploy/helm/adamrms) folder of the repository. It installs AdamRMS, a volume for uploaded files, and by default a MySQL database with its own volume. An Ingress is optional, and you can use a database of your own instead of the one included.

:::caution Not yet confirmed
The chart passes Helm's checks and Kubernetes' own schema validation, and its containers are tested with Docker using the same settings, but the maintainers have not yet installed it on a cluster. If you use it, please [tell us how it went](https://github.com/adam-rms/adam-rms/discussions).
:::

## What you need

- A Kubernetes cluster, version 1.25 or newer, with a default storage class
- Helm 3
- For a public address: an ingress controller, and something that issues certificates, such as [cert-manager](https://cert-manager.io)

## Install

Fetch the chart, then install it with your domain:

```sh
git clone --depth 1 https://github.com/adam-rms/adam-rms.git
helm install adamrms adam-rms/deploy/helm/adamrms \
  --namespace adamrms --create-namespace \
  --set ingress.enabled=true \
  --set ingress.host=rms.example.com \
  --set ingress.className=nginx \
  --set-string 'ingress.annotations.cert-manager\.io/cluster-issuer=letsencrypt'
```

`ingress.className` is the name of your cluster's ingress class, and the annotation on the last line is the one your certificate issuer looks for: change both to suit your cluster, or leave them out.

The first start sets up the database, which takes a couple of minutes:

```sh
kubectl --namespace adamrms rollout status deployment/adamrms
```

Then open `https://` your domain, log in with the username `username` and the password `password!`, change that password straight away, and carry on with [After installing](../after-install.md).

### Trying it without an Ingress

```sh
helm install adamrms adam-rms/deploy/helm/adamrms --namespace adamrms --create-namespace \
  --set rootUrl=http://localhost:8080
kubectl --namespace adamrms port-forward service/adamrms 8080:80
```

Then open [http://localhost:8080](http://localhost:8080).

## Settings

Put the settings you want to change in a file of your own and pass it with `--values`. These are all of them, with their defaults:

<RepoFile path="deploy/helm/adamrms/values.yaml" content={valuesFile} />

This file is [`deploy/helm/adamrms/values.yaml`](https://github.com/adam-rms/adam-rms/blob/main/deploy/helm/adamrms/values.yaml) in the AdamRMS repository ([download](https://raw.githubusercontent.com/adam-rms/adam-rms/main/deploy/helm/adamrms/values.yaml)).

Things to know:

- **The address.** `rootUrl` is the exact address people use. Left empty, it is worked out from `ingress.host`.
- **Passwords.** The database passwords are generated on install, kept in a Secret called `adamrms`, and kept the same on upgrades.
- **One copy only.** The chart runs a single AdamRMS pod. AdamRMS changes the database's structure as it starts, and the volume for uploaded files attaches to one node, so it doesn't scale out as it stands.
- **Port 80 without root.** AdamRMS listens on port 80 as an unprivileged user. The chart allows that with the `net.ipv4.ip_unprivileged_port_start` sysctl, which Kubernetes treats as safe and permits by default.
- **Uninstalling keeps your data.** `helm uninstall` leaves the passwords, the uploaded files and the database's volume in place. Delete the Secret and the PersistentVolumeClaims yourself if you really want them gone.

### Using your own database

```yaml
mysql:
  enabled: false
externalDatabase:
  host: mysql.example.internal
  database: adamrms
  username: adamrms
  existingSecret: adamrms-database   # a Secret with the password under the key "password"
```

### Keeping files in S3-compatible storage

```yaml
files:
  driver: S3
config:
  CONFIG_AWS_S3_BUCKET: my-bucket
  CONFIG_AWS_S3_REGION: eu-west-2
extraEnv:
  - name: CONFIG_AWS_S3_KEY
    valueFrom:
      secretKeyRef: { name: adamrms-s3, key: key }
  - name: CONFIG_AWS_S3_SECRET
    valueFrom:
      secretKeyRef: { name: adamrms-s3, key: secret }
```

See [File & Image Storage](../s3-storage.md) for the other storage settings.

## Backups and upgrading

Back up the database with `mysqldump`:

```sh
kubectl --namespace adamrms exec adamrms-mysql-0 -- sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -u root --single-transaction --no-tablespaces adamrms' | gzip > adamrms.sql.gz
```

and the uploaded files with whatever backs up volumes in your cluster, such as [Velero](https://velero.io). See [Backups](../backups.md).

To upgrade, take a backup, update your copy of the chart (`git pull`), and run `helm upgrade` with the same values, setting `image.tag` to the [release](https://github.com/adam-rms/adam-rms/releases) you want. See [Upgrading](../upgrading.md).
