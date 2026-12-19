#!/usr/bin/env bash
# Sauvegarde compressée de la base PostgreSQL, avec vérification et rotation.
# Variables : DB_HOST, DB_PORT (5432), DB_USER, DB_PASSWORD, DB_NAME, BACKUP_DIR (./backups), BACKUP_KEEP (28).
set -euo pipefail
: "${DB_HOST:?}" "${DB_USER:?}" "${DB_PASSWORD:?}" "${DB_NAME:?}"
dir=${BACKUP_DIR:-./backups}
keep=${BACKUP_KEEP:-28}
mkdir -p "$dir"
file="$dir/wakacm-$(date -u +%Y%m%dT%H%M%SZ).dump"

export PGPASSWORD=$DB_PASSWORD
umask 077
# Format personnalisé : compressé, et relu par pg_restore pour vérifier qu'il est complet.
pg_dump --host="$DB_HOST" --port="${DB_PORT:-5432}" --username="$DB_USER" --format=custom --no-owner \
  --file="$file.part" "$DB_NAME"

# Une sauvegarde tronquée ne doit jamais remplacer une bonne.
if ! pg_restore --list "$file.part" > /dev/null; then
  rm -f "$file.part"
  echo "Sauvegarde incomplète : abandon." >&2
  exit 1
fi
mv "$file.part" "$file"
ls -1t "$dir"/wakacm-*.dump | tail -n "+$((keep + 1))" | xargs -r rm --
echo "Sauvegarde créée : $file"
