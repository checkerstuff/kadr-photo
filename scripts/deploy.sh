#!/usr/bin/env bash
# Запуск из клона проекта на VPS с Docker Compose v2.
set -euo pipefail
cd "$(dirname "$0")/.."
domain="${1:-}"
if [[ ! "$domain" =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$ || ${#domain} -gt 253 ]]; then
  echo 'Укажите имя сайта без https:// и без пути.' >&2
  exit 2
fi
if [[ -f .env ]] && ! grep -Fxq "DOMAIN=$domain" .env; then
  echo 'Проверьте DOMAIN в существующем файле .env. Данные не перезаписаны.' >&2
  exit 2
fi
docker compose version
if ! getent ahostsv4 "$domain" >/dev/null; then
  echo 'Нет записи IPv4 для домена. Проверьте DNS.' >&2
  exit 1
fi
if [[ ! -e .env ]]; then
  (umask 077; set -o noclobber; printf 'DOMAIN=%s\n' "$domain" > .env)
fi
export DOMAIN="$domain"
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 150
docker compose ps
for attempt in {1..18}; do
  if curl -fsS --max-time 6 "https://$domain/healthz" 2>/dev/null | grep -q '"status":"ok"'; then
    printf '\nСайт доступен по адресу https://%s/\n' "$domain"
    exit 0
  fi
  sleep 5
done
echo 'HTTPS пока недоступен. Проверьте IP, порты 80 и 443 и журналы.' >&2
docker compose logs --tail=25 proxy app
exit 1
