/// Adresse du site WAKACM. L'API est la même que celle du site (`/api/v1`, relayée vers le serveur par Vercel).
/// Une autre adresse (essai, serveur local) se donne à la compilation :
/// `flutter run --dart-define=WAKACM_URL=http://10.0.2.2:4200`.
const String appUrl = String.fromEnvironment('WAKACM_URL', defaultValue: 'https://wakacm.vercel.app');

const String apiBase = '$appUrl/api/v1';

/// Identité envoyée au serveur : la liste des sessions du compte affiche « WAKACM mobile ».
const String userAgent = 'WAKACM-Mobile/1.0';

/// Fond de carte, le même que sur le site (frontend/src/app/map/offline-tiles.ts).
const String tileHost = 'https://tiles.openfreemap.org/';
const String mapStyleUrl = '${tileHost}styles/liberty';
