#!/bin/sh
# Run on the EC2 server by the GitHub Actions deploy.
# Reads the repository as a .tar.gz from stdin and releases it.
# Installed with release.sh in /usr/local/lib/go-inboxs, owned by root. The
# server uses those copies, never the uploaded ones, so a push cannot run
# commands as root. Changes to either script must be installed again by hand.
set -eu

commit=$1
case $commit in
    *[!0-9a-f]* | '') echo 'Expected a commit id.' >&2; exit 2 ;;
esac

source=$(mktemp -d /tmp/go-inboxs.XXXXXX)
trap 'rm -rf "$source"' EXIT
head -c 50000000 | tar -xzf - -C "$source" --no-same-owner

sh /usr/local/lib/go-inboxs/release.sh "$source" "$(printf %.7s "$commit")"
