# WAKACM

Navigation GPS à pied, à moto et en voiture au Cameroun.
Angular 21, Spring Boot 3.5 (Java 17), PostgreSQL 16 avec PostGIS. Monolithe modulaire.

## Démarrer en local

Prérequis : Java 17, Maven 3.9, Node.js 22, et Docker Desktop **ou** PostgreSQL 14+ avec l'extension PostGIS.

**1. Créer le fichier `.env`** (demande le mot de passe initial du Super Administrateur et génère les autres secrets) :

```powershell
powershell -ExecutionPolicy Bypass -File scripts\init-env.ps1
```

Sur macOS ou Linux : `bash scripts/init-env.sh`

**2. Lancer PostgreSQL, la messagerie de test et la voix du guidage :**

```
docker compose up -d postgres mail voice
```

Sans Docker : adaptez puis exécutez `scripts/create-local-database.sql` dans PostgreSQL (`psql -U postgres -f ...`).

Vous aviez des données dans l'ancienne base MySQL ? Voir [la migration vers PostgreSQL](docs/migration-postgresql.md).

**3. Lancer le backend** (http://localhost:8080, documentation sur `/swagger-ui.html`) :

```
cd backend
mvn spring-boot:run
```

**4. Lancer l'interface** (http://localhost:4200) :

```
cd frontend
npm ci
npm start
```

**5. Se connecter** avec l'adresse `WAKACM_SUPERADMIN_EMAIL` et le mot de passe choisi à l'étape 1. Un nouveau mot de
passe est exigé immédiatement. Les e-mails envoyés en local s'affichent sur http://localhost:8025.

Le GPS d'un navigateur n'est accessible qu'en HTTPS ou sur `localhost`. Pour essayer sur un téléphone, déployez d'abord
l'application.

## Variables d'environnement

Elles sont toutes décrites dans [.env.example](.env.example). En local, le backend lit `.env` à la racine du projet.

| Variable | Rôle |
|---|---|
| `WAKACM_SUPERADMIN_EMAIL`, `WAKACM_SUPERADMIN_INITIAL_PASSWORD` | Compte créé une seule fois, au premier démarrage |
| `WAKACM_JWT_SECRET` | Signature des jetons, 32 caractères minimum |
| `WAKACM_DB_URL`, `WAKACM_DB_USERNAME`, `WAKACM_DB_PASSWORD` | Connexion PostgreSQL (`jdbc:postgresql://hôte:port/base`) |
| `WAKACM_COOKIE_SECURE` | `true` en production |
| `WAKACM_FRONTEND_URL`, `WAKACM_CORS_ORIGINS` | Adresse publique de l'interface |
| `WAKACM_SMTP_*`, `WAKACM_MAIL_FROM` | E-mails de réinitialisation |
| `WAKACM_VALHALLA_URL`, `WAKACM_PHOTON_URL` | Itinéraires et recherche de lieux |

Après la première connexion, retirez `WAKACM_SUPERADMIN_INITIAL_PASSWORD` : il ne sert plus.

## Tests

```
cd backend
mvn test

cd frontend
npm test -- --watch=false
```

Les tests d'intégration du backend demandent une base **dédiée, vidée à chaque exécution**. Sans ces variables, ils sont
ignorés :

```powershell
$env:WAKACM_TEST_DB_URL = "jdbc:postgresql://localhost:5433/wakacm_test"
$env:WAKACM_TEST_DB_PASSWORD = "<valeur de WAKACM_DB_PASSWORD dans .env>"
mvn test
```

## Documentation

- [État du projet et conformité au cahier des charges](docs/ETAT-DU-PROJET.md) : ce qui est testé, ce qui reste à faire
- [Architecture](docs/ARCHITECTURE.md)
- [Migration de MySQL vers PostgreSQL](docs/migration-postgresql.md)
- [Déploiement, sauvegardes et surveillance](docs/DEPLOIEMENT.md)
- [Collection Postman](docs/WAKACM.postman_collection.json) et [contrat OpenAPI](docs/openapi.json)
