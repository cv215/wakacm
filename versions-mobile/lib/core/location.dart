import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:geolocator/geolocator.dart';

import 'models.dart';

// Position de l'appareil, mêmes règles que `core/location.service.ts` et `core/geolocation.ts`.

/// Certains téléphones ne répondent jamais, ni position ni refus.
const _silence = Duration(seconds: 30);

/// Sans point précis dans ce délai (intérieur, ciel caché), on se contente d'une position approchée.
const _precise = Duration(seconds: 12);

/// GPS éteint ou mal capté : on réessaie seul, sans rien demander.
const _retry = Duration(seconds: 15);

/// Au-delà, la personne a pu se déplacer : une ancienne position ferait partir le trajet du mauvais endroit.
const _fresh = Duration(seconds: 60);

class LivePosition extends LatLon {
  const LivePosition(super.lat, super.lon, this.accuracy, [this.heading, this.speed, this.mocked]);
  final double accuracy;
  final double? heading;
  final double? speed;

  /// Position simulée signalée par Android (application de fausse position) ; null si inconnu.
  final bool? mocked;
}

class LocationError implements Exception {
  const LocationError(this.code, [this.reason]);

  /// GPS_DENIED, GPS_UNAVAILABLE ou GPS_TIMEOUT, comme sur le site.
  final String code;

  /// Cause précise, pour expliquer quoi faire (même idée que `Denial` du site) :
  /// `service` (localisation du téléphone éteinte), `forever` (refus définitif : seuls les réglages le lèvent),
  /// `dismissed` (pas encore autorisée : la demande peut être reposée).
  final String? reason;
}

LivePosition _live(Position p) => LivePosition(
  p.latitude,
  p.longitude,
  p.accuracy,
  p.heading >= 0 && p.speed > 0.5 ? p.heading : null,
  p.speed >= 0 ? p.speed : null,
);

/// Écran de l'application montré avant la demande d'Android (voir `ui/location_primer.dart`) ; vrai pour continuer.
/// Inscrit au démarrage, quand l'interface existe.
Future<bool> Function()? locationPrimer;

/// « Plus tard » choisi : la question n'est plus reposée d'elle-même pendant ce lancement, seulement quand la
/// personne redemande sa position ([LocationService.restart]).
bool _primerDeclined = false;

/// Autorisation et service de localisation ; lève [LocationError] si l'un manque.
Future<void> ensureLocation() async {
  if (!await Geolocator.isLocationServiceEnabled()) throw const LocationError('GPS_UNAVAILABLE', 'service');
  var permission = await Geolocator.checkPermission();
  if (permission == LocationPermission.denied) {
    final primer = locationPrimer;
    if (primer != null) {
      if (_primerDeclined || !await primer()) {
        _primerDeclined = true;
        throw const LocationError('GPS_DENIED', 'dismissed');
      }
    }
    permission = await Geolocator.requestPermission();
  }
  if (permission == LocationPermission.deniedForever) throw const LocationError('GPS_DENIED', 'forever');
  if (permission == LocationPermission.denied) throw const LocationError('GPS_DENIED', 'dismissed');
}

/// Une seule position : précise d'abord, approchée (réseau) si le GPS ne capte pas.
Future<LivePosition> currentPosition({bool precise = true}) async {
  await ensureLocation();
  try {
    return _live(
      await Geolocator.getCurrentPosition(
        locationSettings: LocationSettings(
          accuracy: precise ? LocationAccuracy.high : LocationAccuracy.low,
          timeLimit: const Duration(seconds: 15),
        ),
      ),
    );
  } on TimeoutException {
    throw const LocationError('GPS_TIMEOUT');
  } on PermissionDeniedException {
    throw const LocationError('GPS_DENIED', 'forever');
  } on LocationServiceDisabledException {
    throw const LocationError('GPS_UNAVAILABLE', 'service');
  }
}

/// Position suivie tant qu'un écran en a besoin. Après un échec, la recherche reprend d'elle-même ; au retour des
/// réglages du téléphone (GPS activé, autorisation donnée), elle repart aussitôt.
class LocationService extends ChangeNotifier with WidgetsBindingObserver {
  LocationService._() {
    WidgetsBinding.instance.addObserver(this);
  }

  static final LocationService instance = LocationService._();

  LivePosition? position;
  String? error;

  /// Cause du dernier échec ([LocationError.reason]) ; null si inconnue ou si la position est trouvée.
  String? denial;
  bool locating = false;

  StreamSubscription<Position>? _watch;
  Timer? _silenceTimer;
  Timer? _retryTimer;
  Timer? _approximateTimer;
  DateTime _foundAt = DateTime.fromMillisecondsSinceEpoch(0);
  bool _wanted = false;
  int _run = 0;

  /// Suivi continu. Sans effet si la recherche est déjà en cours : la demande d'autorisation ne s'affiche qu'une fois.
  void start() {
    if (_wanted && _watch != null) return;
    _wanted = true;
    _forgetOld();
    error = null;
    _begin();
  }

  void restart() {
    _primerDeclined = false;
    stop();
    position = null;
    start();
  }

  void stop() {
    _wanted = false;
    _halt();
    notifyListeners();
  }

  /// Le trajet a déplacé la personne : sa position d'avant ne vaut plus rien.
  void forget() {
    position = null;
    notifyListeners();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _wanted && error != null) _begin();
  }

  Future<void> _begin() async {
    _halt();
    final run = ++_run;
    locating = true;
    notifyListeners();
    try {
      await ensureLocation();
    } on LocationError catch (e) {
      if (run == _run) _give(e.code, e.reason);
      return;
    }
    if (run != _run) return;
    _watch = Geolocator.getPositionStream(
      locationSettings: AndroidSettings(accuracy: LocationAccuracy.high, intervalDuration: const Duration(seconds: 1)),
    ).listen((p) => run == _run ? _found(_live(p)) : null, onError: (Object e) => _failed(run, e));
    _approximateTimer = Timer(_precise, () => _approximate(run));
    _silenceTimer = Timer(_silence, () {
      if (locating && run == _run) _give('GPS_TIMEOUT');
    });
  }

  void _halt() {
    _run++;
    _silenceTimer?.cancel();
    _retryTimer?.cancel();
    _approximateTimer?.cancel();
    _watch?.cancel();
    _watch = null;
    locating = false;
  }

  void _found(LivePosition next) {
    _foundAt = DateTime.now();
    position = next;
    error = null;
    denial = null;
    locating = false;
    notifyListeners();
  }

  void _forgetOld() {
    if (DateTime.now().difference(_foundAt) > _fresh) position = null;
  }

  /// L'erreur reste affichée pendant les nouveaux essais, pour que le message ne clignote pas.
  void _give(String code, [String? reason]) {
    _halt();
    error = code;
    denial = reason;
    notifyListeners();
    // Un refus se lève dans les réglages, pas en insistant.
    if (code != 'GPS_DENIED') _retryTimer = Timer(_retry, () => _wanted ? _begin() : null);
  }

  /// Sans GPS précis (intérieur), une position approchée vaut mieux que rien.
  Future<void> _failed(int run, Object e) async {
    if (run != _run) return;
    if (e is PermissionDeniedException) return _give('GPS_DENIED', 'forever');
    if (e is LocationServiceDisabledException) return _give('GPS_UNAVAILABLE', 'service');
    await _approximate(run);
  }

  Future<void> _approximate(int run) async {
    if (run != _run || !locating) return;
    try {
      final last = await Geolocator.getLastKnownPosition();
      if (last != null && DateTime.now().difference(last.timestamp) < _fresh) {
        if (run == _run && locating) _found(_live(last));
        return;
      }
      final approximate = await currentPosition(precise: false);
      if (run == _run && locating) _found(approximate);
    } on LocationError catch (error) {
      // Le flux précis continue : l'erreur n'est montrée que s'il ne donne rien non plus.
      if (run == _run && error.code != 'GPS_TIMEOUT') _give(error.code, error.reason);
    }
  }
}
