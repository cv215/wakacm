import 'dart:convert';
import 'dart:io' show Platform;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';

import 'place_categories.dart';
import 'storage.dart';

/// Textes propres au téléphone : écrans de la maquette qui n'existent pas sur le site, et messages du site qui
/// parlent du navigateur (« l'icône à gauche de l'adresse du site ») réécrits pour une application.
const Map<String, Map<String, String>> _mobile = {
  'fr': {
    'mobile.tagline': 'Le GPS du Cameroun',
    'mobile.intro.palace': 'Palais de l\'Unité',
    'mobile.intro.palaceCity': 'Yaoundé',
    'mobile.intro.coast': 'Golfe de Guinée',
    'mobile.intro.coastCity': 'Côte atlantique',
    'mobile.intro.statue': 'La Nouvelle Liberté',
    'mobile.intro.statueCity': 'Douala',
    'mobile.slide1': 'Découvrez le Cameroun,\nnaviguez simplement.',
    'mobile.slide2': 'Itinéraires optimisés pour la marche, le vélo, la moto et la voiture.',
    'mobile.slide3': 'Alertes vérifiées, cartes hors connexion et guidage vocal.',
    'mobile.or': 'ou',
    'mobile.signUp': 'S’inscrire',
    'mobile.terms':
        'En créant un compte, vous acceptez les conditions d’utilisation et la politique de confidentialité.',
    'mobile.legal': 'Conditions et confidentialité',
    'mobile.whereTo': 'Où souhaitez-vous aller ?',
    'mobile.more': 'Plus',
    'mobile.home': 'Accueil',
    'mobile.profile': 'Profil',
    'mobile.retry': 'Réessayer',
    'mobile.gpsSettings': 'Ouvrir les réglages',
    'error.GPS_DENIED': 'Localisation refusée. Autorisez la position de MyWakaCM dans les réglages du téléphone, ou saisissez votre départ.',
    'mobile.explore': 'Explorer',
    'mobile.usefulPlaces': 'Lieux utiles',
    'mobile.camera': 'Prendre une photo',
    'mobile.gallery': 'Choisir dans la galerie',
    'mobile.cameraDenied': "MyWakaCM n'a pas accès à l'appareil photo. Autorisez-le dans les réglages du téléphone, ou choisissez une photo dans la galerie.",
    'mobile.galleryDenied': "MyWakaCM n'a pas accès à vos photos. Autorisez-le dans les réglages du téléphone.",
    'mobile.photoFailed': "La photo n'a pas pu être récupérée. Réessayez.",
    'mobile.taxiUnavailable': "{app} n'a pas pu s'ouvrir. Vérifiez votre connexion et réessayez.",
    'mobile.presence': 'Je confirme être physiquement devant l’emplacement que je souhaite enregistrer.',
    'mobile.presenceMissing': 'Cochez cette case pour envoyer votre adresse.',
    'mobile.removeZone': 'Supprimer « {name} » ? La carte ne sera plus disponible sans connexion.',
    'mobile.shops': 'Boutique',
    'mobile.view3d': 'Vue 3D : bâtiments en relief',
    'privacy.title': 'Confidentialité et sécurité de vos données',
    'privacy.intro': 'MyWakaCM ne recueille que ce qui sert à vous guider. Vos données ne sont ni vendues, ni louées, ni utilisées pour de la publicité.',
    'privacy.transitTitle': 'Échanges chiffrés',
    'privacy.transit': 'Toutes les communications entre l’application et nos serveurs passent par une connexion chiffrée (HTTPS / TLS) : personne ne peut lire ni modifier vos données en chemin.',
    'privacy.passwordTitle': 'Mot de passe protégé',
    'privacy.password': 'Votre mot de passe n’est jamais enregistré en clair. Seule une empreinte BCrypt, impossible à inverser, est conservée : personne, pas même l’équipe MyWakaCM, ne peut le lire.',
    'privacy.sessionsTitle': 'Connexions sécurisées',
    'privacy.sessions': 'Les jetons de connexion sont tirés au hasard (256 bits) et seule leur empreinte SHA-256 est gardée. L’accès expire au bout de 15 minutes et se renouvelle tout seul ; vous voyez vos appareils connectés et pouvez les déconnecter à tout moment.',
    'privacy.attacksTitle': 'Protection contre les intrusions',
    'privacy.attacks': 'Après plusieurs tentatives de connexion erronées, les essais sont suspendus un moment. Les codes de réinitialisation du mot de passe ne servent qu’une fois et expirent après 15 minutes.',
    'privacy.locationTitle': 'Votre position',
    'privacy.location': 'Votre position sert à calculer vos trajets et à vous proposer les lieux proches. Elle n’est partagée que lorsque vous le décidez : partage de trajet, signalement ou contribution.',
    'privacy.controlTitle': 'Vous gardez le contrôle',
    'privacy.control': 'Vous choisissez combien de temps garder votre historique : les trajets plus anciens sont effacés chaque nuit. Vous pouvez supprimer votre compte à tout moment, sur le site comme dans l\'application (Profil, puis « Supprimer mon compte ») ; vos trajets, favoris, sessions, signalements et photos sont alors effacés définitivement.',
    'privacy.accessTitle': 'Accès limité',
    'privacy.access':
        'Seuls les membres habilités de l’équipe accèdent aux outils de modération, chacun selon ses autorisations.',
    'mobile.privacy': 'Confidentialité',
    'mobile.view2d': 'Revenir à la vue à plat',
    'category.SUPERMARKET': 'Supermarché',
    'category.CHIEFDOM': 'Chefferie',
    'mobile.nearYou': 'Près de vous · {category}',
    'mobile.nearNone': 'Aucun lieu de ce type dans les environs.',
    'mobile.aroundMe': 'Autour de moi',
    'mobile.otherResults': 'Autres résultats',
    'mobile.seeAll': 'Tout voir sur la carte',
    'mobile.needPosition': 'Activez la localisation pour voir les lieux proches de vous.',
    'onSite.denied':
        'Localisation bloquée. Autorisez la position de MyWakaCM dans les réglages du téléphone, puis réessayez.',
    'onSite.slow': 'Le GPS n’est pas encore assez précis. Sortez à ciel ouvert, loin des murs, et restez immobile.',
    'mobile.welcome': 'Trouvez, naviguez, explorez le Cameroun en toute simplicité.',
    'mobile.primer.title': 'Autorisez votre position',
    'mobile.primer.text': 'MyWakaCM a besoin de savoir où vous êtes pour vous guider jusqu’à votre destination.',
    'mobile.primer.route': 'Itinéraires calculés depuis l’endroit où vous êtes',
    'mobile.primer.nearby': 'Pharmacies, stations et autres lieux proches de vous',
    'mobile.primer.voice': 'Guidage vocal pas à pas, même en roulant',
    'mobile.primer.system': 'Le téléphone va maintenant vous poser la question dans sa propre langue. Choisissez « Pendant l’utilisation de l’application » et « Position exacte ».',
    'mobile.primer.allow': 'Continuer',
    'mobile.primer.later': 'Plus tard',
    'mobile.voiceQuiet': 'Le volume du téléphone est coupé : la voix du guidage ne s’entend pas.',
    'mobile.voiceRaise': 'Monter le volume',
    'mobile.voiceInstall': 'Installer une voix',
    'mobile.stopTitle': 'Arrêter le guidage ?',
    'mobile.stopText':
        'Le guidage vocal et le suivi de votre position s’arrêtent. Vous pourrez relancer un itinéraire à tout moment.',
    'mobile.photoTitle': 'Ajouter une photo',
    'mobile.photoText': 'Prenez une photo maintenant ou choisissez-en une dans votre galerie.',
    'mobile.settings.deniedTitle': 'Position refusée',
    'mobile.settings.deniedText': 'MyWakaCM n’a pas le droit d’utiliser votre position. Vous pouvez le lui donner dans les réglages du téléphone.',
    'mobile.settings.deniedSteps': 'Les réglages s’ouvrent dans la langue du téléphone. Touchez « Autorisations » (Permissions), puis « Position » (Location), puis « Autoriser seulement pendant l’utilisation de l’application ».',
    'mobile.settings.offTitle': 'Localisation désactivée',
    'mobile.settings.offText':
        'La localisation de votre téléphone est éteinte : MyWakaCM ne peut pas savoir où vous êtes.',
    'mobile.settings.offSteps': 'Les réglages s’ouvrent dans la langue du téléphone. Activez l’interrupteur « Utiliser la localisation » (Use location), puis revenez dans MyWakaCM.',
    'mobile.locHelp.how': "Comment autoriser la position ?",
    'mobile.locHelp.type': "Saisir mon départ",
    'mobile.locHelp.allow': "Autoriser la position",
    'mobile.proof.mocked': "Votre téléphone signale une fausse position (application de localisation simulée). Désactivez-la, puis reprenez votre position.",
    'mobile.proof.sms': "SMS",
    'mobile.proof.email': "E-mail",
    'mobile.proof.openFailed': "Impossible d'ouvrir cette application. Copiez le lien à la place.",
    'mobile.proof.cameraOnly':
        "Seul l'appareil photo est proposé : une image de la galerie ne peut pas servir de preuve.",
    'mobile.video.play': "Lire la vidéo",
    'mobile.video.pause': "Mettre en pause",
    'mobile.locHelp.turnOn': "Activer la localisation",
    'mobile.locHelp.title.forever': "MyWakaCM n’a pas le droit d’utiliser votre position.",
    'mobile.locHelp.title.service': "La localisation de votre téléphone est éteinte.",
    'mobile.locHelp.title.dismissed': "Vous n’avez pas encore autorisé la position.",
    'mobile.locHelp.title.notFound': "Position introuvable pour le moment.",
    'mobile.locHelp.title.outside': "Vous êtes hors du Cameroun.",
    'mobile.locHelp.forever.1':
        "Touchez « Ouvrir les réglages » : la page de MyWakaCM s’ouvre (dans la langue du téléphone).",
    'mobile.locHelp.forever.2': "Touchez « Autorisations » (Permissions), puis « Position » (Location).",
    'mobile.locHelp.forever.3': "Choisissez « Autoriser seulement pendant l’utilisation de l’application ».",
    'mobile.locHelp.service.1': "Touchez « Activer la localisation » et allumez « Utiliser la localisation », ou faites glisser le haut de l’écran et touchez « Localisation ».",
    'mobile.locHelp.dismissed.1': "Touchez « Autoriser la position ».",
    'mobile.locHelp.dismissed.2': "Dans la fenêtre d’Android, choisissez « Pendant l’utilisation de l’application ».",
    'mobile.locHelp.back': "Revenez dans MyWakaCM : votre position sera trouvée automatiquement.",
  },
  'en': {
    'mobile.tagline': 'The GPS of Cameroon',
    'mobile.intro.palace': 'Unity Palace',
    'mobile.intro.palaceCity': 'Yaoundé',
    'mobile.intro.coast': 'Gulf of Guinea',
    'mobile.intro.coastCity': 'Atlantic coast',
    'mobile.intro.statue': 'La Nouvelle Liberté',
    'mobile.intro.statueCity': 'Douala',
    'mobile.slide1': 'Discover Cameroon,\nfind your way easily.',
    'mobile.slide2': 'Optimised routes for walking, cycling, motorbikes and cars.',
    'mobile.slide3': 'Verified alerts, offline maps and voice guidance.',
    'mobile.or': 'or',
    'mobile.signUp': 'Sign up',
    'mobile.terms': 'By creating an account, you accept the terms of use and the privacy policy.',
    'mobile.legal': 'Terms and privacy',
    'mobile.whereTo': 'Where do you want to go?',
    'mobile.more': 'More',
    'mobile.home': 'Home',
    'mobile.profile': 'Profile',
    'mobile.retry': 'Try again',
    'mobile.gpsSettings': 'Open settings',
    'error.GPS_DENIED':
        'Location denied. Allow MyWakaCM to use your location in the phone settings, or type your starting point.',
    'mobile.explore': 'Explore',
    'mobile.usefulPlaces': 'Useful places',
    'mobile.camera': 'Take a photo',
    'mobile.gallery': 'Choose from gallery',
    'mobile.cameraDenied':
        "MyWakaCM can't use the camera. Allow it in your phone settings, or pick a photo from your gallery.",
    'mobile.galleryDenied': "MyWakaCM can't access your photos. Allow it in your phone settings.",
    'mobile.photoFailed': "The photo couldn't be retrieved. Please try again.",
    'mobile.taxiUnavailable': "{app} couldn't be opened. Check your connection and try again.",
    'mobile.presence': 'I confirm I am physically in front of the place I want to save.',
    'mobile.presenceMissing': 'Tick this box to send your address.',
    'mobile.removeZone': 'Delete “{name}”? The map will no longer be available offline.',
    'mobile.shops': 'Shop',
    'mobile.view3d': '3D view: buildings in relief',
    'privacy.title': 'Privacy and security of your data',
    'privacy.intro':
        'MyWakaCM only collects what it needs to guide you. Your data is never sold, rented or used for advertising.',
    'privacy.transitTitle': 'Encrypted connections',
    'privacy.transit': 'Everything exchanged between the app and our servers goes through an encrypted connection (HTTPS / TLS): nobody can read or change your data on the way.',
    'privacy.passwordTitle': 'Protected password',
    'privacy.password': 'Your password is never stored in plain text. Only a BCrypt fingerprint, which cannot be reversed, is kept: nobody, not even the MyWakaCM team, can read it.',
    'privacy.sessionsTitle': 'Secure sign-ins',
    'privacy.sessions': 'Sign-in tokens are random (256 bits) and only their SHA-256 fingerprint is kept. Access expires after 15 minutes and renews automatically; you can see your signed-in devices and sign them out at any time.',
    'privacy.attacksTitle': 'Protection against intrusions',
    'privacy.attacks': 'After several wrong sign-in attempts, further tries are paused for a while. Password reset codes work only once and expire after 15 minutes.',
    'privacy.locationTitle': 'Your location',
    'privacy.location': 'Your location is used to compute your trips and suggest nearby places. It is only shared when you decide to: trip sharing, reports or contributions.',
    'privacy.controlTitle': 'You stay in control',
    'privacy.control': 'You choose how long your history is kept: older trips are erased every night. You can delete your account at any time, on the website or in the app (Profile, then “Delete my account”); your trips, favourites, sessions, reports and photos are then permanently erased.',
    'privacy.accessTitle': 'Limited access',
    'privacy.access': 'Only authorised team members can use the moderation tools, each within their own permissions.',
    'mobile.privacy': 'Privacy',
    'mobile.view2d': 'Back to flat view',
    'category.SUPERMARKET': 'Supermarket',
    'category.CHIEFDOM': 'Chiefdom',
    'mobile.nearYou': 'Near you · {category}',
    'mobile.nearNone': 'No place of this kind nearby.',
    'mobile.aroundMe': 'Around me',
    'mobile.otherResults': 'Other results',
    'mobile.seeAll': 'See all on the map',
    'mobile.needPosition': 'Turn on location to see places near you.',
    'onSite.denied': 'Location blocked. Allow MyWakaCM to use your location in the phone settings, then try again.',
    'onSite.slow': 'GPS is not precise enough yet. Go outside, away from walls, and stay still.',
    'mobile.welcome': 'Find, navigate and explore Cameroon with ease.',
    'mobile.primer.title': 'Allow your location',
    'mobile.primer.text': 'MyWakaCM needs to know where you are to guide you to your destination.',
    'mobile.primer.route': 'Routes calculated from where you are',
    'mobile.primer.nearby': 'Pharmacies, fuel stations and other places near you',
    'mobile.primer.voice': 'Turn-by-turn voice guidance, even while driving',
    'mobile.primer.system':
        'Your phone will now ask in its own language. Choose “While using the app” and “Precise location”.',
    'mobile.primer.allow': 'Continue',
    'mobile.primer.later': 'Not now',
    'mobile.voiceQuiet': 'The phone volume is off: you cannot hear the guidance voice.',
    'mobile.voiceRaise': 'Turn the volume up',
    'mobile.voiceInstall': 'Install a voice',
    'mobile.stopTitle': 'Stop guidance?',
    'mobile.stopText': 'Voice guidance and location tracking stop. You can start a route again at any time.',
    'mobile.photoTitle': 'Add a photo',
    'mobile.photoText': 'Take a photo now or pick one from your gallery.',
    'mobile.settings.deniedTitle': 'Location denied',
    'mobile.settings.deniedText':
        'MyWakaCM is not allowed to use your location. You can allow it in your phone settings.',
    'mobile.settings.deniedSteps': 'Settings open in your phone’s language. Tap “Permissions”, then “Location”, then “Allow only while using the app”.',
    'mobile.settings.offTitle': 'Location is off',
    'mobile.settings.offText': 'Your phone’s location is turned off, so MyWakaCM cannot tell where you are.',
    'mobile.settings.offSteps':
        'Settings open in your phone’s language. Turn on “Use location”, then come back to MyWakaCM.',
    'mobile.locHelp.how': "How do I allow location?",
    'mobile.locHelp.type': "Type my starting point",
    'mobile.locHelp.allow': "Allow location",
    'mobile.proof.mocked':
        "Your phone reports a fake position (location spoofing app). Turn it off, then take your position again.",
    'mobile.proof.sms': "SMS",
    'mobile.proof.email': "Email",
    'mobile.proof.openFailed': "This app could not be opened. Copy the link instead.",
    'mobile.proof.cameraOnly': "Only the camera is offered: a gallery picture cannot be used as proof.",
    'mobile.video.play': "Play the video",
    'mobile.video.pause': "Pause",
    'mobile.locHelp.turnOn': "Turn on location",
    'mobile.locHelp.title.forever': "MyWakaCM isn’t allowed to use your location.",
    'mobile.locHelp.title.service': "Your phone’s location is turned off.",
    'mobile.locHelp.title.dismissed': "You haven’t allowed location yet.",
    'mobile.locHelp.title.notFound': "Location not found yet.",
    'mobile.locHelp.title.outside': "You are outside Cameroon.",
    'mobile.locHelp.forever.1': "Tap “Open settings”: the MyWakaCM page opens (in your phone’s language).",
    'mobile.locHelp.forever.2': "Tap “Permissions”, then “Location”.",
    'mobile.locHelp.forever.3': "Choose “Allow only while using the app”.",
    'mobile.locHelp.service.1': "Tap “Turn on location” and switch on “Use location”, or swipe down from the top of the screen and tap “Location”.",
    'mobile.locHelp.dismissed.1': "Tap “Allow location”.",
    'mobile.locHelp.dismissed.2': "In the Android window, choose “While using the app”.",
    'mobile.locHelp.back': "Come back to MyWakaCM: your location will be found automatically.",
  },
};

/// Langue de l'application et textes du site (assets/i18n, copiés par tool/sync_i18n.mjs), comme `I18n` du site.
class I18n extends ChangeNotifier {
  I18n._();

  static final I18n instance = I18n._();

  final Map<String, Map<String, String>> _dictionaries = {};
  String lang = 'fr';

  Future<void> init() async {
    for (final code in ['fr', 'en']) {
      final json = jsonDecode(await rootBundle.loadString('assets/i18n/$code.json')) as Map<String, dynamic>;
      _dictionaries[code] = {...json.cast<String, String>(), ..._mobile[code]!};
    }
    // Même règle que le site : français, sauf si l'anglais a été choisi.
    lang = Storage.instance.get<String>('lang') == 'en' ? 'en' : 'fr';
    if (Storage.instance.get<String>('lang') != null) _syncAndroid(lang);
  }

  void use(String language) {
    final next = language == 'en' ? 'en' : 'fr';
    // Enregistré même sans changement : un choix explicite ne se repose plus au lancement suivant.
    Storage.instance.set('lang', next);
    _syncAndroid(next);
    if (next == lang) return;
    lang = next;
    notifyListeners();
  }

  /// Donne aussi la langue à Android (langue propre à l'application, Android 13 et plus) : les textes natifs
  /// (notifications, crédits de la carte…) et la page « Langue de l'application » des réglages la suivent.
  /// Les fenêtres d'autorisation d'Android, elles, restent dans la langue du téléphone.
  static const _android = MethodChannel('wakacm/locale');

  void _syncAndroid(String code) {
    if (!Platform.isAndroid) return;
    _android.invokeMethod<void>('set', code).catchError((Object _) {});
  }

  bool has(String key) => _dictionaries['fr']?.containsKey(key) ?? false;

  /// [language] force une langue : le guidage parle dans la langue de ses instructions, pas forcément celle de l'écran.
  String t(String key, [Map<String, Object?> params = const {}, String? language]) {
    final text = _dictionaries[language ?? lang]![key] ?? _dictionaries['fr']![key] ?? key;
    return text.replaceAllMapped(RegExp(r'\{(\w+)\}'), (m) => params.containsKey(m[1]) ? '${params[m[1]]}' : m[0]!);
  }

  /// Traduit une clé construite à partir d'un code serveur ; renvoie le code si aucune traduction n'existe.
  String code(String prefix, String code) {
    if (has('$prefix.$code')) return t('$prefix.$code');
    // Catégorie ajoutée par l'administration : ses propres libellés.
    final custom = prefix == 'category' ? PlaceCategories.instance.custom[code] : null;
    return custom == null ? code : (lang == 'en' ? custom.en : custom.fr);
  }

  String error(String code) => has('error.$code') ? t('error.$code') : t('error.INTERNAL_ERROR');

  String distance(num meters) {
    if (meters < 1000) {
      final step = meters > 100 ? 10 : 1;
      return '${(meters / step).round() * step} m';
    }
    final digits = meters < 100000 ? 1 : 0;
    return '${NumberFormat.decimalPatternDigits(locale: lang, decimalDigits: digits).format(meters / 1000)} km';
  }

  String duration(num seconds) {
    final minutes = (seconds / 60).round().clamp(1, 1 << 30);
    if (minutes < 60) return '$minutes min';
    final rest = minutes % 60;
    return '${minutes ~/ 60} h${rest > 0 ? ' ${rest.toString().padLeft(2, '0')}' : ''}';
  }

  String time(Object date) => DateFormat.Hm(lang).format(_date(date));

  String dateTime(Object date) => DateFormat.yMMMd(lang).add_Hm().format(_date(date));

  String date(Object date) => DateFormat.yMMMd(lang).format(_date(date));

  DateTime _date(Object date) => (date is DateTime ? date : DateTime.parse('$date')).toLocal();
}

/// Raccourci : `t('auth.login')`.
String t(String key, [Map<String, Object?> params = const {}]) => I18n.instance.t(key, params);
