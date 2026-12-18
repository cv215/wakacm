#!/usr/bin/env bash
# Sauvegarde compressée de la base, avec vérification et rotation.
# Variables : DB_HOST, DB_PORT (3306), DB_USER, DB_PASSWORD, DB_NAME, BACKUP_DIR (./backups), BACKUP_KEEP (28).
set -euo pipefail
: "${DB_HOST:?}" "${DB_USER:?}" "${DB_PASSWORD:?}" "${DB_NAME:?}"
dir=${BACKUP_DIR:-./backups}
keep=${BACKUP_KEEP:-28}
mkdir -p "$dir"
file="$dir/wakacm-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"

export MYSQL_PWD=$DB_PASSWORD
umask 077
mysqldump --host="$DB_HOST" --port="${DB_PORT:-3306}" --user="$DB_USER" --single-transaction --no-tablespaces \
  --routines --triggers --set-gtid-purged=OFF "$DB_NAME" | gzip > "$file.part"

# Une sauvegarde tronquée ne doit jamais remplacer une bonne.
gzip -t "$file.part"
if ! zcat "$file.part" | tail -n 1 | grep -q 'Dump completed'; then
  rm -f "$file.part"
  echo "Sauvegarde incomplète : abandon." >&2
  exit 1
fi
mv "$file.part" "$file"
ls -1t "$dir"/wakacm-*.sql.gz | tail -n "+$((keep + 1))" | xargs -r rm --
echo "Sauvegarde créée : $file"
