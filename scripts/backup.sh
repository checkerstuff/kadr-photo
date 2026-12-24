#!/usr/bin/env bash
# На время копирования останавливаем запись в SQLite и каталог фотографий.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
mkdir -p backups
archive="backups/kadr-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"
if [[ -e "$archive" || -e "$archive.part" ]]; then exit 1; fi
if ! docker compose ps --status running --services | grep -qx app; then
  echo 'Контейнер app должен быть запущен.' >&2
  exit 1
fi
trap 'docker compose start app' EXIT
docker compose stop app
docker compose run --rm --no-deps -T app tar -czf - -C /data . > "$archive.part"
tar -tzf "$archive.part" > /dev/null
mv "$archive.part" "$archive"
printf 'Копия сохранена в %s\n' "$archive"
