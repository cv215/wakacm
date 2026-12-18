# État du projet

Version 1.0.0. Ce document distingue ce qui a été réellement vérifié de ce qui ne l'a pas été.

## Vérifications effectuées

| Vérification | Résultat |
|---|---|
| Compilation du backend avec Java 17 | Réussie |
| Migrations Flyway sur MySQL 8.0 vierge, puis redémarrage sur base existante | Réussies |
| Tests backend, dont 17 parcours d'API sur un vrai MySQL | 31 sur 31 |
| Compilation de production Angular 21 | Réussie, sans avertissement |
| Tests frontend | 14 sur 14 |
| Parcours complet dans Chrome : inscription, recherche, itinéraire, guidage, déviation, recalcul, partage, arrivée | Réussi |
| Téléchargement d'une zone, puis guidage avec le réseau coupé | Réussi |
| Sauvegarde puis restauration MySQL | Réussie |

**Conditions de ces tests.** Les parcours Chrome utilisaient des positions GPS simulées par l'outil de test et des
réponses enregistrées au format de Valhalla et Photon. Les services réels ont été interrogés à part, à Yaoundé :
Valhalla renvoie de vrais itinéraires moto en français, et Photon reconnaît les carrefours d'Emana.

## Recherche de lieux

La recherche utilise un annuaire intégré d'environ 61 000 lieux (`backend/src/main/resources/places/cameroun.tsv.gz`), tiré
d'OpenStreetMap et d'Overture Maps. Elle tolère les fautes et reconnaît un lieu par son voisinage (« tradex éleveur »).
Photon n'est interrogé que pour les noms inconnus. Pour actualiser l'annuaire, suivez l'en-tête de
`scripts/build-places.py`, puis redémarrez le backend. Un lieu encore absent s'ajoute dans **Administration > Lieux** ou
par une contribution ; il apparaît alors en tête des résultats.

Ajouter un lieu demande son nom, sa ville et son quartier ; la photo est facultative. Une fois le lieu validé, sa photo
s'affiche à l'arrivée des personnes qui s'y rendent. Sans photo, l'arrivée est seulement annoncée.

## Ce qui n'a pas été vérifié

- **Construction avec Maven et Docker.** Le code a été compilé directement avec `javac` et les mêmes bibliothèques,
  car Maven Central était inaccessible. Lancez `mvn package` avant tout déploiement.
- **Déploiement Render et Vercel.** Les fichiers sont prêts mais n'ont jamais été exécutés.
- **Déplacements réels.** Obligatoires avant validation, à pied, à moto et en voiture, dans plusieurs villes.
- **Qualité de la voix.** Sur téléphone, la voix de WAKACM (dossier `voice`, moteur libre Piper) est jouée comme un son ;
  celle de l'appareil prend le relais sans réseau. Testé avec un téléphone simulé ; écoute à faire sur de vrais appareils.
- **iPhone et Safari**, tests de charge et audit de sécurité externe.
- **Script `init-env.ps1`**, écrit pour Windows mais non exécuté.

## Critères de validation (cahier des charges, § 23)

| N° | Critère | État |
|---|---|---|
| 1 | Création de compte et connexion | Testé |
| 2 | Super Administrateur créé automatiquement | Testé |
| 3 | Géolocalisation autorisée | Testé avec GPS simulé ; terrain à faire |
| 4 | Départ manuel si le GPS est refusé | Testé |
| 5 | Recherche de destination | Testé |
| 6 | Quatre moyens de transport (à pied, vélo, moto, voiture) | Testé |
| 7 | Plusieurs itinéraires | Testé |
| 8 | Distances et durées | Testé |
| 9 | Bouton Démarrer mon trajet | Testé |
| 10 | Flèche de position | Testé avec GPS simulé ; terrain à faire |
| 11 | Instructions vocales | Textes et moments testés ; écoute à faire sur téléphone |
| 12 | Recalcul d'itinéraire | Testé avec GPS simulé ; terrain à faire |
| 13 | Points de repère | Développé ; le référentiel est vide au départ |
| 14 | Modes clair et sombre | Testé |
| 15 | Français et anglais | Testé |
| 16 | Signalement des problèmes routiers | Testé |
| 17 | Validation des contributions | Testé |
| 18 | Partage de trajet | Testé |
| 19 | Téléchargement des cartes | Testé avec des tuiles factices |
| 20 | Contrôle des fonctionnalités | Testé |
| 21 | Fonctionnalités désactivées invisibles | Testé |
| 22 | Endpoints sécurisés | Testé |
| 23 | Smartphone et ordinateur | Testé dans Chrome |
| 24 | Sauvegardes et surveillance | Script testé ; copie externe et alertes à mettre en place |

## Limites connues

- **Arrière-plan.** Un navigateur suspend le GPS quand le téléphone est verrouillé. WAKACM empêche la mise en veille
  quand l'appareil le permet, mais un guidage écran éteint demande une application native.
- **Profil moto.** Valhalla le considère comme expérimental. L'interface l'indique à l'utilisateur.
- **Trafic.** Aucun fournisseur en temps réel n'est branché : seules les alertes validées sont prises en compte.
- **Hors connexion.** La carte des environs et des trajets calculés s'enregistre seule (`map/offline-maps.ts`). Le guidage suit un itinéraire déjà calculé ; le recalcul demande Internet. Pour une région entière,
  seuls les grands axes sont téléchargés.
- **Quartiers.** Ils sont annoncés une fois enregistrés dans Administration > Géographie. Aucun n'est fourni, pour ne
  pas inventer de données.
- **Erreurs du navigateur.** Leur collecte centralisée n'est pas développée.

## Choix à valider

1. **Couleurs.** Le cahier des charges cite le vert émeraude ; la maquette est bleue. La maquette, « référence visuelle
   principale », a été suivie.
2. **Nom.** La maquette affiche « CapCameroun » ; l'application affiche « WAKACM ».
3. **Bouton de départ.** « Démarrer mon trajet » (cahier des charges) remplace « Démarrer votre trajet » (maquette).
4. **Fond de carte.** CARTO, utilisé dans la maquette, exige une clé. OpenFreeMap le remplace, gratuitement.
5. **Angular Material.** Non utilisé : vos instructions le demandent « si nécessaire » et la maquette a ses propres
   composants.
6. **Pages hors maquette.** Accueil, comptes, historique, administration, etc. prolongent le style de la maquette, qui
   ne montre que le planificateur et le guidage.
7. **Lombok** a été ajouté au backend pour éviter le code répétitif des entités.
