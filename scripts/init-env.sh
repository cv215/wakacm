#!/usr/bin/env bash
# Crée le fichier .env avec des secrets aléatoires. N'écrase jamais un fichier existant.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -f .env ]]; then
  echo "Le fichier .env existe déjà : rien n'a été modifié."
  exit 0
fi

secret() { head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c "$1"; }

while true; do
  read -rsp "Mot de passe initial du Super Administrateur : " password; echo
  if [[ ${#password} -ge 10 && ${#password} -le 72 && $password =~ ^[A-Za-z0-9._@%+=:,-]+$ && $password =~ [A-Za-z] && $password =~ [0-9] ]]; then
    break
  fi
  echo "10 à 72 caractères, avec une lettre et un chiffre. Symboles acceptés : . _ @ % + = : , -"
done

db_password=$(secret 24)
umask 077
while IFS= read -r line; do
  case "$line" in
    WAKACM_SUPERADMIN_INITIAL_PASSWORD=*) echo "WAKACM_SUPERADMIN_INITIAL_PASSWORD=$password" ;;
    WAKACM_JWT_SECRET=*) echo "WAKACM_JWT_SECRET=$(secret 48)" ;;
    WAKACM_DB_PASSWORD=*) echo "WAKACM_DB_PASSWORD=$db_password" ;;
    MYSQL_ROOT_PASSWORD=*) echo "MYSQL_ROOT_PASSWORD=$(secret 24)" ;;
    *) echo "$line" ;;
  esac
done < .env.example > .env
echo "Fichier .env créé. Conservez-le en lieu sûr et ne le publiez jamais."
