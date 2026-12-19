#!/usr/bin/env bash
# Restaure une sauvegarde dans une base VIDE. Refuse d'écraser une base contenant déjà des tables.
# Usage : DB_HOST=... DB_USER=... DB_PASSWORD=... DB_NAME=... scripts/restore.sh backups/wakacm-XXXX.dump
set -euo pipefail
: "${DB_HOST:?}" "${DB_USER:?}" "${DB_PASSWORD:?}" "${DB_NAME:?}"
file=${1:?Indiquez le fichier de sauvegarde}
export PGPASSWORD=$DB_PASSWORD
connection=(--host="$DB_HOST" --port="${DB_PORT:-5432}" --username="$DB_USER")

pg_restore --list "$file" > /dev/null
tables=$(psql "${connection[@]}" -d "$DB_NAME" -At -c \
  "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name <> 'spatial_ref_sys'")
if [[ $tables != 0 ]]; then
  echo "La base $DB_NAME contient déjà $tables tables. Restaurez dans une base vide, vérifiez, puis basculez." >&2
  exit 1
fi
pg_restore "${connection[@]}" --dbname="$DB_NAME" --no-owner --exit-on-error "$file"
echo "Restauration terminée dans $DB_NAME."
