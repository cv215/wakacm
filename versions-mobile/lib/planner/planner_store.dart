import 'package:flutter/foundation.dart';

import '../core/api.dart';
import '../core/geo.dart';
import '../core/i18n.dart';
import '../core/models.dart';
import '../core/network.dart';
import '../core/session.dart';
import '../core/storage.dart';

// État du planificateur, conservé quand on passe d'un écran à l'autre (`routing/planner.store.ts`).

const _savedLimit = 6;

class SavedRoutes {
  SavedRoutes(this.savedAt, this.routes);
  SavedRoutes.fromJson(Json j)
    : savedAt = j['savedAt'] as String? ?? '',
      routes = ((j['routes'] as List?) ?? const []).cast<Json>().map(RouteInfo.fromJson).toList();
  final String savedAt;
  final List<RouteInfo> routes;
  Json toJson() => {'savedAt': savedAt, 'routes': routes.map((r) => r.raw).toList()};
}

class PlannerStore extends ChangeNotifier {
  PlannerStore._() {
    // Changer de langue traduit aussi les trajets affichés, sans les recalculer ni les remplacer.
    I18n.instance.addListener(_retranslate);
    Session.instance.onClear.add(clear);
  }

  static final PlannerStore instance = PlannerStore._();

  int _run = 0;

  Place? origin;
  Place? destination;

  /// Vrai tant que le départ suit la position de l'appareil ; une saisie manuelle l'interrompt.
  bool followsDevice = true;
  TransportMode mode = TransportMode.CAR;
  List<RouteInfo> routes = const [];
  int? selectedId;
  int avoided = 0;
  bool fromStorage = false;

  RouteInfo? get selected => routes.where((r) => r.id == selectedId).firstOrNull;

  void update(VoidCallback change) {
    change();
    notifyListeners();
  }

  void setOrigin(Place? place) => update(() => origin = place);

  void setDestination(Place? place) => update(() => destination = place);

  void select(int id) => update(() => selectedId = id);

  /// Mêmes trajets dans la langue de l'interface ; null si le serveur ne peut pas les traduire.
  Future<List<RouteInfo>?> translate(List<RouteInfo> list) async {
    final language = I18n.instance.lang;
    try {
      final found = (await Api.instance.get<List<dynamic>>('/routes/instructions', {
        'ids': list.map((r) => r.id).join(','),
        'language': language,
      })).cast<Json>();
      if (found.isEmpty || language != I18n.instance.lang) return null;
      return [
        for (final route in list)
          RouteInfo.fromJson({...route.raw, ...?found.where((f) => f['id'] == route.id).firstOrNull}),
      ];
    } catch (_) {
      return null; // Le trajet reste guidé dans sa langue d'origine.
    }
  }

  Future<void> _retranslate() async {
    final list = routes;
    if (!Network.instance.online || list.every((r) => r.language == I18n.instance.lang)) return;
    final translated = await translate(list);
    if (translated == null || routes != list) return;
    update(() => routes = translated);
    _save(translated);
  }

  Future<void> calculate() async {
    final from = origin;
    final to = destination;
    if (from == null || to == null) return;
    // Un changement de trajet pendant le calcul rend la réponse en cours caduque.
    final run = ++_run;
    try {
      final response = await request(from, to, mode);
      if (run != _run) return;
      _show(response.routes, false);
      avoided = response.avoided;
      notifyListeners();
      _save(response.routes);
    } catch (error) {
      if (run != _run) return;
      final saved = ApiError.from(error).offline ? _findSaved(to) : null;
      if (saved == null) rethrow;
      _show(saved.routes, true);
      notifyListeners();
    }
  }

  Future<RouteResponse> request(Place from, Place to, TransportMode mode) async {
    Json end(Place place) => {
      'label': _cut(fullName(place), 200),
      'point': {'lat': place.lat, 'lon': place.lon},
    };
    final json = await Api.instance.post<Json>('/routes/calculate', {
      'origin': end(from),
      'destination': end(to),
      'mode': mode.name,
      'language': I18n.instance.lang,
    });
    return RouteResponse.fromJson(json);
  }

  List<SavedRoutes> saved() {
    final list = Storage.instance.get<List<dynamic>>(Account.key('routes')) ?? const [];
    try {
      return list.cast<Json>().map(SavedRoutes.fromJson).where((s) => s.routes.isNotEmpty).toList();
    } catch (_) {
      return const [];
    }
  }

  void openSaved(SavedRoutes item) {
    _run++;
    followsDevice = false;
    Place asPlace(Endpoint end) => Place.user(end.label, end.point);
    origin = asPlace(item.routes.first.origin);
    destination = asPlace(item.routes.first.destination);
    mode = item.routes.first.mode;
    _show(item.routes, true);
    notifyListeners();
  }

  /// Aller quelque part depuis un autre écran : on part de là où l'on est.
  void goTo(Place place) {
    followDevice();
    destination = place;
    reset();
  }

  /// Le départ redevient la position de l'appareil.
  void followDevice() {
    if (followsDevice) return;
    origin = null;
    followsDevice = true;
    notifyListeners();
  }

  void swap() {
    final from = origin;
    followsDevice = false;
    origin = destination;
    destination = from;
    reset();
  }

  void reset() {
    _run++;
    routes = const [];
    selectedId = null;
    avoided = 0;
    fromStorage = false;
    notifyListeners();
  }

  /// Tout oublier, à la déconnexion : le compte suivant ne doit rien voir.
  void clear() {
    origin = destination = null;
    followsDevice = true;
    mode = TransportMode.CAR;
    reset();
  }

  void _show(List<RouteInfo> list, bool stored) {
    routes = list;
    selectedId = list.first.id;
    avoided = 0;
    fromStorage = stored;
  }

  /// Les derniers itinéraires restent sur l'appareil : le guidage fonctionne ensuite sans réseau.
  void _save(List<RouteInfo> list) {
    bool same(SavedRoutes s) =>
        s.routes.first.mode == list.first.mode &&
        _close(s.routes.first.destination.point, list.first.destination.point) &&
        _close(s.routes.first.origin.point, list.first.origin.point);
    final next = [
      SavedRoutes(DateTime.now().toUtc().toIso8601String(), list),
      ...saved().where((s) => !same(s)),
    ].take(_savedLimit);
    Storage.instance.set(Account.key('routes'), next.map((s) => s.toJson()).toList());
  }

  SavedRoutes? _findSaved(LatLon to) =>
      saved().where((s) => s.routes.first.mode == mode && _close(s.routes.first.destination.point, to)).firstOrNull;

  bool _close(LatLon a, LatLon b) => (a.lat - b.lat).abs() < 0.002 && (a.lon - b.lon).abs() < 0.002;

  static String _cut(String text, int max) => text.length > max ? text.substring(0, max) : text;
}
