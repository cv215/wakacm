# Déploiement

## Adresses de production (MyWakaCM)

| Rôle | Adresse |
| --- | --- |
| Site (Vercel) | `https://www.mywakacm.com` (`https://mywakacm.com` y redirige) |
| Serveur (Render) | `https://api.mywakacm.com` (CNAME vers `wakacm.onrender.com`) |

- Le site appelle `/api/v1` sur sa propre adresse ; `frontend/vercel.json` relaie vers `https://api.mywakacm.com`.
  Même adresse pour le navigateur : pas de CORS, et le cookie de session reste `SameSite=Strict`.
- L'application Flutter appelle directement `https://api.mywakacm.com/api/v1` (`versions-mobile/lib/config.dart`).
- Sur Render : `WAKACM_CORS_ORIGINS=https://www.mywakacm.com,https://mywakacm.com,https://wakacm.vercel.app`
  et `WAKACM_FRONTEND_URL=https://www.mywakacm.com` (liens des e-mails).

## Base PostgreSQL

Créez une base PostgreSQL avec PostGIS chez un hébergeur (Aiven, Neon, Supabase…). Les extensions `postgis`, `pg_trgm`
et `unaccent` sont créées par la première migration. Notez l'adresse au format
`jdbc:postgresql://HÔTE:PORT/BASE?sslmode=require`, l'utilisateur et le mot de passe.

## Backend sur Render

1. Poussez le projet dans un dépôt Git privé.
2. Sur Render : **New > Blueprint**, puis choisissez le dépôt. `render.yaml` crée le backend (avec un disque persistant
   pour les photos) et la voix du guidage. Les disques exigent une offre payante. Renseignez `WAKACM_DB_URL`,
   `WAKACM_DB_USERNAME` et `WAKACM_DB_PASSWORD` avec la base ci-dessus.
3. Renseignez les valeurs demandées : Super Administrateur, adresse de l'interface et SMTP.
   `WAKACM_FRONTEND_URL` et `WAKACM_CORS_ORIGINS` valent toutes deux `https://votre-domaine`.
4. Vérifiez `https://votre-backend.onrender.com/actuator/health` : la réponse attendue est `{"status":"UP"}`.

La voix du guidage est un service privé supplémentaire (`wakacm-voice`, environ 400 Mo de mémoire). Sans lui,
l'application fonctionne, mais reste muette sur les téléphones dépourvus de synthèse vocale.
Voix françaises : corpus SIWIS, licence CC BY 4.0 (à créditer) ; voix anglaise : domaine public.

## Interface sur Vercel

1. Dans `frontend/vercel.json`, remplacez `REMPLACER-PAR-VOTRE-BACKEND` par le nom de votre service Render.
2. Importez le dépôt dans Vercel avec `frontend` comme dossier racine.
3. Ajoutez votre domaine. Vercel fournit le certificat HTTPS.

## Environnements

Local, développement, préproduction et production utilisent le même code. Créez un Blueprint Render et un projet Vercel
par environnement, chacun avec ses propres secrets. En production, `SPRING_PROFILES_ACTIVE=prod` masque Swagger et force
les cookies sécurisés.

## Fournisseurs cartographiques

Les adresses par défaut sont des services publics gratuits, soumis à un usage raisonnable et sans garantie de
disponibilité. **Avant une ouverture au public**, hébergez Valhalla et Photon avec l'extrait OpenStreetMap du Cameroun,
puis changez `WAKACM_VALHALLA_URL` et `WAKACM_PHOTON_URL`.

## Sauvegardes

`scripts/backup.sh` crée une sauvegarde vérifiée et conserve 28 versions. Avec Docker Compose, le service `backup` la
lance quatre fois par jour : `docker compose --profile complet up -d`.

En production, exécutez ce script depuis une tâche planifiée ayant accès à PostgreSQL (`pg_dump` et `pg_restore` requis) et copiez le résultat **hors de
Render** (stockage objet). Cette copie externe reste à mettre en place avec le fournisseur de votre choix.

Tester une restauration, au moins une fois par mois, dans une base vide :

```
DB_HOST=... DB_USER=... DB_PASSWORD=... DB_NAME=wakacm_restauration scripts/restore.sh backups/wakacm-XXXX.dump
```

## Surveillance

- **Administration > Surveillance** : base de données, Valhalla, Photon, e-mails, mémoire.
- `/actuator/health` : à relier à un service externe de surveillance de disponibilité.
- Les erreurs du backend sont dans les journaux Render. La collecte des erreurs du navigateur reste à choisir.
