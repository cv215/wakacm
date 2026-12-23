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

## Pannes, cache Redis et stockage des photos

### Alertes de panne
Toute erreur du serveur (réponse 500), du site (erreur JavaScript) ou de l'application mobile (erreur Flutter) est
enregistrée dans la table `error_events`, regroupée par erreur, puis :
- affichée dans **Administration → Pannes** (superadmin, permission `MONITORING_VIEW`), avec la cause (pile d'appels),
  l'écran, la version, l'appareil et le nombre d'occurrences ; bouton « Marquer résolue » ;
- notifiée au superadmin (cloche des notifications) ;
- envoyée par **e-mail** aux superadmins (et à `WAKACM_SUPERADMIN_EMAIL`) via le SMTP déjà configuré : à la première
  apparition, quand une panne résolue revient, puis au plus toutes les 6 h ; 20 e-mails par heure au maximum.

Variable facultative : `WAKACM_ALERT_EMAILS` — autres adresses à prévenir, séparées par des virgules.

### PostGIS
Déjà utilisé (repères, signalements). La migration V7 ajoute une colonne géographique indexée (GiST) aux
établissements, sites touristiques et quartiers. « À proximité » lit seulement le cercle demandé (`ST_DWithin`) et
trie par distance avec l'index (`<->`). Rien à configurer : l'extension `postgis` est active depuis la V1.

### Cache Redis (facultatif)
Sans configuration, le cache reste en mémoire (comme avant). Pour un cache partagé et conservé après redémarrage :
Render → New → **Key Value** (offre gratuite possible), même région que le service, puis sur le service `wakacm` :
`WAKACM_REDIS_URL=redis://red-xxxxx:6379` (adresse interne fournie par Render). Si Redis ne répond pas, le serveur
continue avec le cache mémoire. État visible dans Administration → Paramètres → Surveillance.

### Stockage objet des photos (facultatif)
Sans configuration, les photos restent dans PostgreSQL (table `stored_files`). Avec un stockage compatible S3
(ex. Cloudflare R2, 10 Go gratuits) :
`WAKACM_S3_BUCKET`, `WAKACM_S3_ENDPOINT` (R2 : `https://<id-compte>.r2.cloudflarestorage.com`),
`WAKACM_S3_REGION` (`auto` pour R2), `WAKACM_S3_ACCESS_KEY`, `WAKACM_S3_SECRET_KEY`.
Les nouvelles photos y vont directement ; les anciennes y sont déplacées en arrière-plan par lots de 25 toutes les
5 minutes, puis effacées de la base. Si le stockage ne répond pas, la photo est gardée en base : rien n'est perdu.
