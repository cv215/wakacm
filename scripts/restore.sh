#!/usr/bin/env bash
# Restaure une sauvegarde dans une base VIDE. Refuse d'écraser une base contenant déjà des tables.
# Usage : DB_HOST=... DB_USER=... DB_PASSWORD=... DB_NAME=... scripts/restore.sh backups/wakacm-XXXX.sql.gz
set -euo pipefail
: "${DB_HOST:?}" "${DB_USER:?}" "${DB_PASSWORD:?}" "${DB_NAME:?}"
file=${1:?Indiquez le fichier de sauvegarde}
export MYSQL_PWD=$DB_PASSWORD
client=(mysql --host="$DB_HOST" --port="${DB_PORT:-3306}" --user="$DB_USER")

gzip -t "$file"
tables=$("${client[@]}" -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '$DB_NAME'")
if [[ $tables != 0 ]]; then
  echo "La base $DB_NAME contient déjà $tables tables. Restaurez dans une base vide, vérifiez, puis basculez." >&2
  exit 1
fi
zcat "$file" | "${client[@]}" "$DB_NAME"
echo "Restauration terminée dans $DB_NAME."
