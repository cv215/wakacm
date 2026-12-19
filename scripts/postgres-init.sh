#!/usr/bin/env bash
# Premier démarrage du PostgreSQL de Docker : base dédiée aux tests d'intégration (vidée à chaque exécution).
set -euo pipefail
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  -c "CREATE DATABASE wakacm_test OWNER \"$POSTGRES_USER\""
