#!/bin/sh
# Runs as root on the EC2 server: sh release.sh <source folder> <label>
# Builds the image, tests it on a spare port, then replaces the live container.
set -eu

cd "$1"
image=go-inboxs:$(date -u +%Y%m%d-%H%M%S)-$2

# One release at a time.
exec 9>/run/lock/go-inboxs-release.lock
flock 9

start() { # name port image; an empty host port lets Docker allocate one
    docker run -d --name "$1" --restart unless-stopped --memory 64m \
        --log-opt max-size=10m --log-opt max-file=3 \
        -p "127.0.0.1:$2:80" "$3" >/dev/null
}
healthy() { # port
    for _ in 1 2 3 4 5 6 7 8 9 10; do
        if curl -fs -m 3 "http://127.0.0.1:$1/" | grep -q 'id="configurator"'; then return 0; fi
        sleep 1
    done
    return 1
}

docker build -t "$image" .

docker rm -f go-inboxs-check >/dev/null 2>&1 || true
check_port=''
if start go-inboxs-check '' "$image"; then
    check_port=$(docker port go-inboxs-check 80/tcp |
        sed -n 's/^127\.0\.0\.1:\([0-9][0-9]*\)$/\1/p')
fi
if [ -z "$check_port" ] || ! healthy "$check_port"; then
    docker logs --tail 20 go-inboxs-check || true
    docker rm -f go-inboxs-check >/dev/null 2>&1 || true
    echo "New image failed its test; the live site was not changed." >&2
    exit 1
fi
echo "Checked new image on 127.0.0.1:$check_port"
docker rm -f go-inboxs-check >/dev/null

previous=$(docker inspect -f '{{.Config.Image}}' go-inboxs 2>/dev/null || true)
docker rm -f go-inboxs >/dev/null 2>&1 || true
if ! start go-inboxs 8083 "$image" || ! healthy 8083; then
    docker rm -f go-inboxs >/dev/null 2>&1 || true
    if [ -n "$previous" ]; then start go-inboxs 8083 "$previous"; fi
    echo "Release failed; went back to: ${previous:-nothing}" >&2
    exit 1
fi

# Keep the five newest images of this site; Docker refuses to remove one in use.
docker images go-inboxs --format '{{.Tag}}' | sort -r | tail -n +6 |
    while read -r tag; do docker rmi "go-inboxs:$tag" >/dev/null 2>&1 || true; done

echo "Live: $image (before: ${previous:-none})"
