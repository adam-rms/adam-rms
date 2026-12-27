#!/usr/bin/env bash
#
# Checks every installer under deploy/ that can be checked without the platform it is for: shell scripts are
# linted, Compose files are read by "docker compose config", the Helm chart by "helm lint", and every other file
# must parse. Run from anywhere; needs docker, shellcheck, helm and python3 with PyYAML.

set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

echo "== Shell scripts"
shellcheck install.sh docker-compose/backup.sh docker-compose/restore.sh tests/*.sh

echo "== Compose files"
# Stand-ins for the values a .env file or the platform would provide
export DB_PASSWORD=x DB_ROOT_PASSWORD=x ADAMRMS_URL=https://rms.example.com
export SERVICE_URL_ADAMRMS=https://rms.example.com SERVICE_USER_MYSQL=x SERVICE_PASSWORD_MYSQL=x SERVICE_PASSWORD_MYSQLROOT=x
for file in */docker-compose.yml; do
    docker compose --project-name adamrms --file "$file" config --quiet
    echo "ok  $file"
done

echo "== Helm chart"
helm lint helm/adamrms
helm template adamrms helm/adamrms > /dev/null
helm template adamrms helm/adamrms --set ingress.enabled=true --set ingress.host=rms.example.com > /dev/null
helm template adamrms helm/adamrms --set mysql.enabled=false --set externalDatabase.host=db --set externalDatabase.password=x --set files.driver=S3 > /dev/null

echo "== Other files parse"
python3 - <<'PYTHON'
import glob, json, tomllib, xml.dom.minidom
import yaml

for name in ["caprover/adamrms.yml", "cloud-init/user-data.yaml", "digitalocean/app.yaml", "render/render.yaml"]:
    yaml.safe_load(open(name))
    print("ok ", name)
assert open("cloud-init/user-data.yaml").readline().strip() == "#cloud-config", "cloud-init files must start with #cloud-config"
json.load(open("dokploy/meta.json"))
tomllib.load(open("dokploy/template.toml", "rb"))
xml.dom.minidom.parse("unraid/adamrms.xml")
print("ok  dokploy/meta.json, dokploy/template.toml, unraid/adamrms.xml")
PYTHON

echo "All installers pass"
