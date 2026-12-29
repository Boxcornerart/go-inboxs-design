#!/bin/sh
# CI-only integration check on an isolated GitHub runner, never the live server.
# The previous deployment failed when another service occupied port 8084.
set -eu
sh -n deploy/release.sh
docker run -d --name occupied-staging-port -p 127.0.0.1:8084:80 site
sudo sh deploy/release.sh "$PWD" ci
curl -fsS --retry 5 --retry-delay 1 --retry-all-errors http://127.0.0.1:8083/ | cmp - index.html
docker inspect --format '{{.State.Running}}' occupied-staging-port | grep -qx true
