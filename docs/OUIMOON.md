# Ouvrir Ouimoon avec la destination remplie depuis MyWakaCM

Quand une personne choisit « Commander un taxi avec Ouimoon » dans MyWakaCM (site ou application Android),
MyWakaCM ouvre Ouimoon avec le trajet dans l'adresse. Aujourd'hui Ouimoon ignore ces paramètres : la personne doit
coller la destination (MyWakaCM la copie avant d'ouvrir Ouimoon). Pour que la destination soit remplie toute seule,
Ouimoon doit lire les paramètres ci-dessous à l'ouverture.

## Lien envoyé

```
https://ouimoon.com/?source=mywakacm&dest_name=Akwa%20Palace%20Hotel%2C%20Akwa&dest_lat=4.051100&dest_lon=9.695300&from_lat=4.043500&from_lon=9.696600
```

| Paramètre   | Toujours présent | Contenu                                                  |
| ----------- | ---------------- | -------------------------------------------------------- |
| `source`    | oui              | `mywakacm`                                               |
| `dest_name` | oui              | Nom lisible de la destination (encodé pour une URL)      |
| `dest_lat`  | oui              | Latitude de la destination, degrés décimaux, 6 décimales |
| `dest_lon`  | oui              | Longitude de la destination                              |
| `from_lat`  | non              | Latitude du départ (position de la personne)             |
| `from_lon`  | non              | Longitude du départ                                      |

Les paramètres sont dans la partie « recherche » de l'adresse (`?…`), avant un éventuel `#/…` : le routage par `#`
de l'application web Ouimoon n'est pas modifié.

## À ajouter dans Ouimoon (Flutter web)

Au démarrage de l'écran de commande d'une course :

```dart
final params = Uri.base.queryParameters;
final lat = double.tryParse(params['dest_lat'] ?? '');
final lon = double.tryParse(params['dest_lon'] ?? '');
if (params['source'] == 'mywakacm' && lat != null && lon != null) {
  // Pré-remplir la destination (nom + position) ; le départ si from_lat / from_lon sont donnés.
  final name = params['dest_name'] ?? '';
  final fromLat = double.tryParse(params['from_lat'] ?? '');
  final fromLon = double.tryParse(params['from_lon'] ?? '');
  // … appeler ici la fonction de Ouimoon qui choisit la destination (et le départ), puis afficher le prix.
}
```

Points d'attention :

- Vérifier que les coordonnées sont au Cameroun avant de les utiliser, et laisser la personne les modifier.
- Ne pas lancer la commande automatiquement : seulement pré-remplir, la personne confirme.
- Le jour où Ouimoon aura une application Android, déclarer `https://ouimoon.com` en App Link
  (`/.well-known/assetlinks.json`) pour que ce même lien ouvre directement l'application avec les mêmes paramètres.

## Côté MyWakaCM

- Site : `frontend/src/app/core/taxi.ts` (`TAXI`, `taxiLink`).
- Application Flutter : `versions-mobile/lib/config.dart` (`taxiUrl`, `taxiLink`).
