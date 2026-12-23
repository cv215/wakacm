import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

import '../config.dart';
import '../core/api.dart';
import '../core/geo.dart';
import '../core/i18n.dart';
import '../core/location.dart';
import '../core/models.dart';
import '../core/network.dart';
import '../core/session.dart';
import '../planner/planner_store.dart';
import '../ui/widgets.dart';
import 'announcer.dart';
import 'route_tracker.dart';
import 'trip_sync.dart';
import 'voice.dart';

// Guidage en temps réel à partir du GPS du téléphone, et de lui seul (`navigation/navigation.service.ts`).

enum NavigationState { idle, waiting, active, arrived }

const _shareInterval = Duration(seconds: 10);
const _rerouteInterval = Duration(seconds: 15);
const _maxSpeed = 70.0; // m/s, soit environ 250 km/h

class TripShare {
  const TripShare(this.token, this.expiresAt);
  final String token;
  final String expiresAt;
  String get url => '$appUrl/suivi/$token';
}

class NavigationService extends ChangeNotifier {
  NavigationService._() {
    I18n.instance.addListener(_languageChanged);
    Session.instance.onClear.add(() => unawaited(stop()));
  }

  static final NavigationService instance = NavigationService._();

  final _api = Api.instance;
  final _voice = Voice.instance;

  NavigationState state = NavigationState.idle;
  RouteInfo? route;
  List<RouteInfo> alternatives = const [];
  Progress? progress;
  String? gpsError;
  bool weakSignal = false;
  bool rerouting = false;
  Trip? trip;
  TripShare? share;
  double travelledM = 0;

  /// Photo du lieu d'arrivée, cherchée dès le départ : le réseau peut manquer à l'arrivée.
  ({String name, String path})? destinationPhoto;

  bool get active => state != NavigationState.idle;

  late RouteTracker _tracker;
  late Announcer _announcer;
  StreamSubscription<Position>? _watch;
  LatLon? _lastPoint;
  DateTime _lastPointAt = DateTime.fromMillisecondsSinceEpoch(0);
  DateTime _lastShared = DateTime.fromMillisecondsSinceEpoch(0);
  DateTime _lastReroute = DateTime.fromMillisecondsSinceEpoch(0);
  bool _photoRequested = false;

  /// Langue des instructions en cours : textes et voix ne doivent jamais se contredire.
  String get _lang => route?.language ?? I18n.instance.lang;

  Future<void> start(RouteInfo next) async {
    _follow(next);
    alternatives = const [];
    trip = null;
    share = null;
    travelledM = 0;
    _lastPoint = null;
    progress = null;
    weakSignal = false;
    destinationPhoto = null;
    _photoRequested = false;
    state = NavigationState.waiting;
    notifyListeners();
    _say(
      I18n.instance.t('voice.start', {
        'destination': shortName(next.destination.label),
        'duration': spokenDuration(_lang, next.durationS),
      }, _lang),
    );
    _watchPosition();
    unawaited(WakelockPlus.enable().catchError((Object _) {}));
    unawaited(_loadPhoto(next));
    try {
      trip = Trip.fromJson(await _api.post<Json>('/trips', {'routeId': next.id}));
      notifyListeners();
    } catch (error) {
      // Sans réseau, le guidage continue ; seul l'enregistrement du trajet est impossible.
      Toasts.info(t(ApiError.from(error).offline ? 'nav.offlineTrip' : 'nav.unsavedTrip'));
    }
  }

  void retryGps() => _watchPosition();

  Future<void> stop({bool arrived = false}) async {
    if (state == NavigationState.idle) return;
    final current = trip;
    final distanceM = travelledM.round();
    await _watch?.cancel();
    _watch = null;
    unawaited(WakelockPlus.disable().catchError((Object _) {}));
    trip = null;
    share = null;
    if (arrived) {
      state = NavigationState.arrived;
      notifyListeners();
      unawaited(_loadPhoto(route!));
    } else {
      _voice.silence();
      close();
    }
    if (current != null) {
      try {
        await TripSync.instance.finish(tripId: current.id, distanceM: distanceM, arrived: arrived);
      } catch (error) {
        Toasts.error(error);
      }
    }
  }

  void close() {
    state = NavigationState.idle;
    progress = null;
    route = null;
    gpsError = null;
    destinationPhoto = null;
    notifyListeners();
  }

  Future<void> chooseAlternative(RouteInfo next) async {
    final previous = route;
    _follow(next);
    alternatives = [...alternatives.where((r) => r.id != next.id), ?previous];
    notifyListeners();
    await _attach(next);
  }

  Future<TripShare> startSharing() async {
    final json = await _api.post<Json>('/trips/${trip!.id}/share');
    share = TripShare(json['token'] as String, json['expiresAt'] as String);
    _lastShared = DateTime.fromMillisecondsSinceEpoch(0);
    notifyListeners();
    return share!;
  }

  Future<void> stopSharing() async {
    await _api.delete('/trips/${trip!.id}/share');
    share = null;
    notifyListeners();
  }

  /// Sans photo enregistrée, ou sans réseau, l'arrivée est seulement annoncée. Un échec est retenté à l'arrivée.
  Future<void> _loadPhoto(RouteInfo of) async {
    if (_photoRequested) return;
    _photoRequested = true;
    try {
      final photo = await _api.get<Json?>('/places/photo', {
        'label': of.destination.label,
        'lat': of.destination.point.lat,
        'lon': of.destination.point.lon,
      });
      if (photo == null || route?.destination.label != of.destination.label) return;
      destinationPhoto = (name: photo['name'] as String? ?? '', path: photo['path'] as String);
      notifyListeners();
    } catch (_) {
      _photoRequested = false;
    }
  }

  void _follow(RouteInfo next) {
    route = next;
    _tracker = RouteTracker(next);
    _announcer = Announcer(next);
  }

  void _watchPosition() {
    unawaited(_watch?.cancel());
    gpsError = null;
    notifyListeners();
    unawaited(() async {
      try {
        await ensureLocation();
      } on LocationError catch (error) {
        gpsError = error.code;
        notifyListeners();
        return;
      }
      _watch = Geolocator.getPositionStream(
        locationSettings: AndroidSettings(
          accuracy: LocationAccuracy.bestForNavigation,
          intervalDuration: const Duration(seconds: 1),
          // À l'arrêt, le téléphone ne réveille pas l'appli pour des positions identiques : calculs et batterie ménagés.
          distanceFilter: 2,
          // Le service au premier plan garde le GPS actif quand l'écran s'éteint ou qu'une autre appli est ouverte.
          foregroundNotificationConfig: ForegroundNotificationConfig(
            notificationTitle: 'MyWakaCM',
            notificationText: t('nav.title'),
            enableWakeLock: true,
          ),
        ),
      ).listen(_onPosition, onError: _onError);
    }());
  }

  void _onError(Object error) {
    gpsError = error is PermissionDeniedException
        ? 'GPS_DENIED'
        : error is LocationServiceDisabledException
        ? 'GPS_UNAVAILABLE'
        : 'GPS_TIMEOUT';
    notifyListeners();
  }

  void _onPosition(Position position) {
    if (state == NavigationState.arrived || state == NavigationState.idle) return;
    gpsError = null;
    final fix = Fix(
      position.latitude,
      position.longitude,
      accuracy: position.accuracy,
      heading: position.heading >= 0 ? position.heading : null,
      speed: position.speed >= 0 ? position.speed : null,
    );
    final next = _tracker.update(fix);
    weakSignal = next == null;
    if (next == null) return notifyListeners();
    state = NavigationState.active;
    progress = next;
    _measure(fix);
    _sharePosition(next);
    notifyListeners();
    if (next.arrived) {
      _say(I18n.instance.t('voice.arrived', const {}, _lang), urgent: true);
      unawaited(stop(arrived: true));
      return;
    }
    if (next.offRoute) {
      unawaited(_reroute(fix));
      return;
    }
    for (final (index, phrase) in _announcer.next(next).indexed) {
      _say(phrase, urgent: index == 0 && next.toStepM < 60);
    }
  }

  /// Cumule les déplacements réels, en ignorant les tremblements du GPS à l'arrêt.
  void _measure(Fix fix) {
    final last = _lastPoint;
    final moved = last != null ? distance(last, fix) : 0.0;
    if (last != null && moved < (fix.accuracy / 2 > 5 ? fix.accuracy / 2 : 5)) return;
    final now = DateTime.now();
    final seconds = now.difference(_lastPointAt).inMilliseconds / 1000;
    // Un saut impossible (plus de 250 km/h) vient d'une position fausse du GPS : il n'est pas compté.
    if (last == null || moved <= _maxSpeed * (seconds < 1 ? 1 : seconds)) travelledM += moved;
    _lastPoint = fix;
    _lastPointAt = now;
  }

  void _sharePosition(Progress next) {
    final current = trip;
    if (share == null || current == null || DateTime.now().difference(_lastShared) < _shareInterval) return;
    _lastShared = DateTime.now();
    unawaited(
      _api
          .put<void>('/trips/${current.id}/position', {
            'position': next.position.toJson(),
            'remainingM': next.remainingM.round(),
            'remainingS': next.remainingS,
          })
          .catchError((Object _) {}), // La position suivante remplacera celle-ci.
    );
  }

  Future<void> _reroute(LatLon from) async {
    if (rerouting || DateTime.now().difference(_lastReroute) < _rerouteInterval) return;
    _lastReroute = DateTime.now();
    rerouting = true;
    notifyListeners();
    _say(I18n.instance.t('voice.rerouting', const {}, _lang), urgent: true);
    final current = route!;
    try {
      final response = await PlannerStore.instance.request(
        Place.user(t('planner.myPosition'), LatLon(from.lat, from.lon)),
        Place.user(current.destination.label, current.destination.point),
        current.mode,
      );
      if (!active) return;
      _follow(response.routes.first);
      alternatives = response.routes.skip(1).toList();
      _say(
        I18n.instance.t('voice.rerouted', {'duration': spokenDuration(_lang, response.routes.first.durationS)}, _lang),
      );
      await _attach(response.routes.first, LatLon(from.lat, from.lon));
    } catch (error) {
      final api = ApiError.from(error);
      Toasts.info(api.offline ? t('nav.offlineReroute') : I18n.instance.error(api.code));
    } finally {
      rerouting = false;
      notifyListeners();
    }
  }

  Future<void> _attach(RouteInfo next, [LatLon? position]) async {
    final current = trip;
    if (current == null) return;
    try {
      await _api.post<void>('/trips/${current.id}/reroute', {
        'routeId': next.id,
        'position': (position ?? next.origin.point).toJson(),
      });
    } catch (_) {
      // L'historique gardera l'itinéraire de départ ; le guidage suit bien le nouveau.
    }
  }

  void _say(String text, {bool urgent = false}) {
    if (Features.instance.enabled('VOICE_GUIDANCE')) _voice.speak(text, urgent: urgent, lang: _lang);
  }

  /// La langue a changé en route : mêmes manœuvres, nouveaux mots, et la voix le confirme aussitôt.
  Future<void> _languageChanged() async {
    final current = route;
    if (current == null || current.language == I18n.instance.lang) return;
    final planned = PlannerStore.instance.routes.where((r) => r.id == current.id).firstOrNull;
    if (planned?.language == I18n.instance.lang) return _adopt(planned!);
    if (!Network.instance.online) return;
    final translated = await PlannerStore.instance.translate([current, ...alternatives]);
    if (translated == null || translated.first.language == current.language || route != current) return;
    alternatives = translated.skip(1).toList();
    _adopt(translated.first);
  }

  void _adopt(RouteInfo translated) {
    route = translated;
    _announcer.route = translated;
    notifyListeners();
    if (state != NavigationState.arrived) _say(t('voice.language'), urgent: true);
  }
}
