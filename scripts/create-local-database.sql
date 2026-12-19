-- À exécuter avec un compte administrateur PostgreSQL (psql -U postgres -f ...) si vous n'utilisez pas Docker.
-- Remplacez le mot de passe par la valeur de WAKACM_DB_PASSWORD de votre fichier .env.
-- L'extension PostGIS doit être installée sur le serveur (paquet postgis).
CREATE USER wakacm WITH PASSWORD 'REMPLACER';
CREATE DATABASE wakacm OWNER wakacm;
CREATE DATABASE wakacm_test OWNER wakacm;
\c wakacm
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
\c wakacm_test
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
