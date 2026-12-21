/// Adresse du site MyWakaCM (liens de suivi partagés).
/// Une autre adresse (essai, serveur local) se donne à la compilation :
/// `flutter run --dart-define=WAKACM_URL=http://10.0.2.2:4200`.
const String appUrl = String.fromEnvironment('WAKACM_URL', defaultValue: 'https://www.mywakacm.com');

/// Serveur MyWakaCM (Render), appelé directement par l'application : pas de détour par le site.
/// Si seul WAKACM_URL est donné (essai local), l'API suit cette adresse comme avant ;
/// sinon `--dart-define=WAKACM_API_URL=...` choisit un autre serveur.
const String apiUrl = String.fromEnvironment(
  'WAKACM_API_URL',
  defaultValue: bool.hasEnvironment('WAKACM_URL') ? appUrl : 'https://api.mywakacm.com',
);

const String apiBase = '$apiUrl/api/v1';

/// Identité envoyée au serveur : la liste des sessions du compte affiche « WAKACM mobile ».
const String userAgent = 'MyWakaCM-Mobile/1.0';

/// Fond de carte, le même que sur le site (frontend/src/app/map/offline-tiles.ts).
const String tileHost = 'https://tiles.openfreemap.org/';
const String mapStyleUrl = '${tileHost}styles/liberty';
