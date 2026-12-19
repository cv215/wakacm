# Architecture

## Vue d'ensemble

```
Navigateur (Angular, PWA) ── /api ──> Spring Boot ──> PostgreSQL (PostGIS)
        │                                  ├──> Valhalla (itinéraires)
        └──> OpenFreeMap (tuiles)          └──> Photon (recherche de lieux)
```

L'interface appelle toujours `/api` sur sa propre adresse. Le proxy de développement, puis Vercel, transmettent au
backend. Le cookie de session reste ainsi de première partie, ce qu'exige Safari.

## Backend : `com.wakacm`

Chaque module sépare Controller, Service, Repository, Entity, DTO et, si utile, Mapper.

| Module | Responsabilité |
|---|---|
| `auth`, `security`, `role`, `user` | Comptes, sessions, jetons, permissions, limitation de débit |
| `geography`, `landmark`, `location` | Régions, villes, quartiers, points de repère, recherche unifiée |
| `routing` | Calcul et classement des itinéraires |
| `trip`, `sharing`, `navigation` | Trajets, historique, partage, favoris, zones hors connexion |
| `report`, `roadcondition` | Signalements, alertes, évaluation des routes |
| `business`, `tourism` | Établissements, avis, lieux touristiques |
| `featuremanagement` | Activation, test, programmation, publication progressive |
| `administration`, `statistics`, `notification` | Pilotage, journal, surveillance, notifications |

### Changer de fournisseur

`RoutingProvider` et `GeocodingProvider` sont des interfaces. Écrivez une nouvelle implémentation ; le reste de
l'application ne change pas.

### Itinéraires

Trois profils Valhalla distincts : `pedestrian`, `motorcycle`, `auto`. L'itinéraire moto n'est jamais déduit de celui de
la voiture. Les routes barrées ou impraticables **validées** sont transmises au moteur pour être contournées.

Le meilleur compromis (`RouteScorer`) est une durée équivalente : durée, plus 30 secondes par kilomètre, plus des
pénalités pour les alertes validées et le mauvais état des routes. Un état inconnu n'est jamais pénalisé ni inventé.

### Sécurité

- Jeton d'accès de 15 minutes, gardé en mémoire. Jeton de rafraîchissement en cookie `HttpOnly`, `SameSite=Strict`,
  renouvelé à chaque usage. La réutilisation d'un ancien jeton ferme la session.
- Un cookie par compte, et un compte propre à chaque fenêtre : deux comptes restent ouverts côte à côte.
- Session et droits relus à chaque requête : une suspension s'applique immédiatement.
- BCrypt (coût 12), verrouillage après 5 erreurs, limitation par adresse IP.
- Jetons de partage et de réinitialisation : seule leur empreinte est enregistrée.
- Photos décodées puis réencodées : contenu piégé rejeté, position GPS de la photo effacée.
- La position n'est enregistrée que pendant un partage actif, puis effacée.
- Chaque fonctionnalité désactivée est refusée par l'API, pas seulement masquée.

### Ajouter une fonctionnalité contrôlable

1. Ajoutez sa valeur dans `FeatureCode` et sa ligne dans une nouvelle migration Flyway.
2. Annotez le contrôleur avec `@RequiresFeature`.
3. Côté Angular, utilisez `featureEnabled('CODE')` sur la route et `features.enabled('CODE')` dans l'interface.

## Base de données

`V1` crée le schéma, `V2` les données de référence. Ne modifiez jamais une migration publiée : ajoutez `V3`, `V4`…
`roads`, `road_segments` et `subdivisions` existent dans le schéma mais ne sont pas encore alimentées.

## Frontend : `src/app`

- `core` : API, session, traduction, thème, fonctionnalités actives.
- `navigation/route-tracker.ts` : situe le GPS sur le tracé, détecte les déviations et l'arrivée.
- `navigation/announcer.ts` : décide quoi annoncer, et quand.
- `map/offline-tiles.ts` : téléchargement des zones et lecture hors connexion.
- Textes : `core/i18n/fr.ts` et `en.ts`. Une traduction manquante bloque la compilation.
- Couleurs et typographies de la maquette Figma : variables en tête de `styles.scss`.
