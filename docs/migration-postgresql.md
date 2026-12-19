# Migration de MySQL vers PostgreSQL

Depuis décembre 2026, WAKACM utilise PostgreSQL avec PostGIS. PostGIS calcule les zones et les distances sur la carte.
Deux extensions servent la recherche d'adresses : `pg_trgm` tolère les fautes de frappe, et `unaccent` ignore les
accents.

Les anciennes données MySQL sont copiées **une seule fois**, automatiquement, au démarrage du backend :

- MySQL n'est que lu : il n'est jamais modifié et reste une sauvegarde complète.
- La copie se fait en une seule transaction. Si une erreur survient, ou si le nombre de lignes d'une seule table
  diffère entre les deux bases, rien n'est gardé dans PostgreSQL et le backend refuse de démarrer.
- Une fois des comptes présents dans PostgreSQL, l'import ne se relance plus, même si les variables restent définies.

## En ligne (Render + Aiven)

1. **Créer la base PostgreSQL.** Sur [Aiven](https://console.aiven.io) : *Create service* > *PostgreSQL* > offre
   gratuite. Une fois le service démarré, notez l'hôte, le port, l'utilisateur (`avnadmin`), le mot de passe et le
   nom de la base (`defaultdb`).

2. **Préparer les variables sur Render** (service `wakacm` > *Environment*) :

   | Variable | Valeur |
   |---|---|
   | `WAKACM_IMPORT_MYSQL_URL` | la valeur **actuelle** de `WAKACM_DB_URL` (l'adresse MySQL) |
   | `WAKACM_IMPORT_MYSQL_USERNAME` | la valeur actuelle de `WAKACM_DB_USERNAME` |
   | `WAKACM_IMPORT_MYSQL_PASSWORD` | la valeur actuelle de `WAKACM_DB_PASSWORD` |
   | `WAKACM_DB_URL` | `jdbc:postgresql://HÔTE:PORT/defaultdb?sslmode=require` |
   | `WAKACM_DB_USERNAME` | `avnadmin` |
   | `WAKACM_DB_PASSWORD` | le mot de passe PostgreSQL |

   Enregistrez avec **Save only**, sans redéployer : l'ancienne version ne sait pas parler à PostgreSQL.

3. **Envoyer le code** sur GitHub (`main`). Render redéploie le backend.

4. **Vérifier les journaux Render.** La ligne attendue est :
   `Import MySQL terminé : N lignes copiées et vérifiées, table par table : {...}`.
   Connectez-vous ensuite à l'application, puis cherchez une adresse validée.

5. **Retirer** les trois variables `WAKACM_IMPORT_MYSQL_*`. Gardez la base MySQL d'Aiven quelques semaines comme
   sauvegarde avant de la supprimer.

Si le déploiement échoue, Render laisse l'ancienne version en ligne et les données restent intactes dans MySQL.
Corrigez la cause indiquée par la ligne `Import MySQL échoué…` des journaux, puis redéployez.

## En local (Docker)

```
docker compose up -d postgres
docker compose --profile ancien-mysql up -d mysql
```

Mettez dans `.env` :

- `WAKACM_DB_URL=jdbc:postgresql://localhost:5433/wakacm` ;
- `WAKACM_IMPORT_MYSQL_URL=jdbc:mysql://localhost:3306/wakacm?allowPublicKeyRetrieval=true&useSSL=false`, avec le port
  de votre MySQL ;
- `WAKACM_IMPORT_MYSQL_USERNAME` et `WAKACM_IMPORT_MYSQL_PASSWORD`.

Démarrez le backend une fois, puis videz les trois variables d'import. Le volume Docker `mysql-data` garde l'ancienne
base : ne le supprimez qu'après avoir vérifié vos données.

## Photos

Les photos sont enregistrées dans la base (table `stored_files`), et plus sur le disque : le disque d'un hébergeur
gratuit comme Render est effacé à chaque redémarrage.

Une photo restée sur le disque d'un ancien serveur est relue puis recopiée en base. En revanche, une photo déjà effacée
par Render est perdue : son auteur doit la renvoyer.

Différences à connaître pour le code :

- Les recherches sans accents ni majuscules passent par la fonction SQL `wk_plain(texte)`. MySQL faisait ce travail
  avec sa collation `utf8mb4_0900_ai_ci`. `wk_plain` est utilisable en JPQL.
- Les requêtes de zone utilisent `location && ST_MakeEnvelope(ouest, sud, est, nord, 4326)`.
