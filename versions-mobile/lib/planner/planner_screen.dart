import 'dart:async';

import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../app/shell.dart';
import '../config.dart';
import '../core/api.dart';
import '../core/area_cache.dart';
import '../core/categories.dart';
import '../core/geo.dart';
import '../core/i18n.dart';
import '../core/location.dart';
import '../core/models.dart';
import '../core/network.dart';
import '../core/session.dart';
import '../core/storage.dart';
import '../ui/icons.dart';
import '../ui/popup.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'place_search_screen.dart';
import 'planner_store.dart';
import 'wakacm_map.dart';

// Planificateur (maquettes « Planificateur », « Départ manuel », « Choix du transport », « Itinéraires
// alternatives »), mêmes règles que `map/planner.page.ts`.

/// En dessous de cet écart, un mouvement n'est que du bruit GPS.
const _moveM = 25.0;
const _nameRefreshM = 150.0;

class PlannerScreen extends StatefulWidget {
  const PlannerScreen({super.key});

  @override
  State<PlannerScreen> createState() => _PlannerScreenState();
}

class _PlannerScreenState extends State<PlannerScreen> {
  final _store = PlannerStore.instance;
  final _location = LocationService.instance;
  final _map = GlobalKey<WakacmMapState>();
  final _sheet = DraggableScrollableController();

  bool _calculating = false;

  /// Ce qui empêche le calcul, affiché jusqu'à la prochaine saisie.
  String _problem = '';
  LatLon? _center;
  ({String name, LatLon at})? _nearby;
  late bool _awaitingOrigin = _store.destination != null && _store.routes.isEmpty;
  int _calculation = 0;
  List<AlertInfo> _areaAlerts = const [];
  int _areaRequest = 0;
  List<Place> _publicPlaces = const [];

  /// Zones déjà chargées : les grands lieux changent rarement, les alertes vite.
  final _placesCache = AreaCache<List<Place>>(const Duration(minutes: 10));
  final _alertsCache = AreaCache<List<AlertInfo>>(const Duration(minutes: 1));
  int _placesRequest = 0;

  /// Point touché sur la carte, en attente d'un choix : y aller ou en partir.
  Place? _picked;
  bool _followsBefore = true;

  @override
  void initState() {
    super.initState();
    // Un ancien départ saisi à la main ne revient pas à la visite suivante.
    if (_store.routes.isEmpty && _store.destination == null) _store.followDevice();
    _center = _store.origin;
    _followsBefore = _store.followsDevice;
    _store.addListener(_storeChanged);
    _location.addListener(_positionChanged);
    if (_store.followsDevice) _location.start();
    _positionChanged();
  }

  @override
  void dispose() {
    _store.removeListener(_storeChanged);
    _location.removeListener(_positionChanged);
    _location.stop();
    _sheet.dispose();
    super.dispose();
  }

  // ---------- Suivi de la position ----------

  /// La position est suivie tant que le départ est « ma position ».
  void _storeChanged() {
    if (_store.followsDevice != _followsBefore) {
      _followsBefore = _store.followsDevice;
      if (_store.followsDevice) {
        _location.start();
      } else {
        _location.stop();
      }
    }
    if (mounted) setState(() {});
  }

  void _positionChanged() {
    final position = _location.position;
    if (position != null && _store.followsDevice) _followDevice(position);
    if (mounted) setState(() {});
  }

  void _followDevice(LatLon position) {
    if (!inCameroon(position)) return;
    final origin = _store.origin;
    final moved = origin != null ? distance(origin, position) : double.infinity;
    // Un itinéraire affiché garde son point de départ : il ne doit pas changer sous les yeux de l'utilisateur.
    if (origin != null && (_store.routes.isNotEmpty || _calculating)) return;
    if (moved >= _moveM) _setOrigin(position, origin == null);
    if (_awaitingOrigin && _store.destination != null) unawaited(_calculate());
  }

  void _setOrigin(LatLon position, bool first) {
    final point = LatLon(position.lat, position.lon);
    _store.setOrigin(Place.user(t('planner.myPosition'), point));
    if (first) setState(() => _center = point);
    unawaited(_nameArea(point));
  }

  Future<void> _nameArea(LatLon point) async {
    final known = _nearby;
    if (known != null && distance(known.at, point) < _nameRefreshM) return;
    try {
      final json = await Api.instance.get<Json?>('/places/reverse', {
        'lat': point.lat.toStringAsFixed(4),
        'lon': point.lon.toStringAsFixed(4),
        'lang': I18n.instance.lang,
      });
      final place = json == null ? null : Place.fromJson(json);
      // « Rue 1.754 » ne parle à personne : pour une rue, on préfère le quartier.
      final area = place?.type == 'STREET' ? (place!.detail ?? '').split(', ').take(2).join(', ') : '';
      final name = area.isNotEmpty ? area : (place != null ? fullName(place) : '');
      if (mounted) setState(() => _nearby = place != null ? (name: name, at: point) : null);
    } catch (_) {
      // Le nom du quartier est un confort : la position suffit pour calculer l'itinéraire.
    }
  }

  String get _locationError {
    final position = _location.position;
    final error = _location.error;
    if (error != null) return I18n.instance.error(error);
    return position != null && !inCameroon(position) ? I18n.instance.error('OUTSIDE_COVERAGE') : '';
  }

  String get _locationText {
    final position = _location.position;
    if (position == null) return t('nav.waiting');
    final near = _nearby;
    final accuracy = t('planner.accuracy', {
      'distance': I18n.instance.distance(position.accuracy < 1 ? 1 : position.accuracy),
    }).replaceAll(' ', '\u00a0');
    return '${near != null ? t('planner.near', {'name': near.name}) : t('planner.found')} · $accuracy';
  }

  /// Bouton « ma position » : reprend le suivi automatique et recentre la carte.
  /// Explique d'abord, dans la langue de l'application, quoi faire dans les réglages d'Android.
  Future<void> _openSettings({required bool permission}) async {
    if (!await showSettingsGuide(context, permission: permission)) return;
    await (permission ? Geolocator.openAppSettings() : Geolocator.openLocationSettings());
  }

  void _locate() {
    _store.origin = null;
    _store.reset();
    _awaitingOrigin = _store.destination != null;
    _location.restart();
    _store.update(() => _store.followsDevice = true);
    final position = _location.position;
    if (position != null) _map.currentState?.show(position, zoom: 15);
  }

  // ---------- Saisie des lieux ----------

  Future<void> _chooseDestination() async {
    final result = await PlaceSearchScreen.open(
      context,
      label: t('planner.whereTo'),
      hint: t('planner.destinationPlaceholder'),
      near: _store.origin,
      initial: _store.destination == null ? '' : fullName(_store.destination!),
    );
    if (result is! PlaceChosen || !mounted) return;
    _problem = '';
    _store.setDestination(result.place);
    _destinationPicked();
  }

  Future<void> _chooseOrigin() async {
    final result = await PlaceSearchScreen.open(
      context,
      label: t('planner.origin'),
      hint: t('planner.originPlaceholder'),
      near: _store.destination,
      initial: _store.followsDevice || _store.origin == null ? '' : fullName(_store.origin!),
      origin: true,
    );
    if (!mounted || result == null) return;
    if (result is UseMyPosition) return _locate();
    final place = (result as PlaceChosen).place;
    _problem = '';
    _store.update(() {
      _store.followsDevice = false;
      _store.origin = place;
    });
    _originPicked(place);
  }

  void _originPicked(Place place) {
    _store.reset();
    setState(() => _center = place);
    if (_store.destination != null) unawaited(_calculate());
  }

  /// Destination choisie : le calcul part tout de suite, ou dès que la position est connue.
  void _destinationPicked() {
    _store.reset();
    _awaitingOrigin = false;
    _refreshOrigin();
    if (_store.origin != null) {
      unawaited(_calculate());
    } else {
      _awaitingOrigin = true;
    }
  }

  /// Après un trajet, le départ affiché est encore l'ancien : on reprend la position du moment.
  void _refreshOrigin() {
    if (!_store.followsDevice) return;
    final position = _location.position;
    if (position != null) {
      _followDevice(position);
    } else {
      _store.setOrigin(null);
    }
  }

  void _swap() {
    _store.swap();
    if (_store.origin != null && _store.destination != null) unawaited(_calculate());
  }

  /// Fermer le trajet : retour à la recherche « Où souhaitez-vous aller ? ».
  void _close() {
    _problem = '';
    _awaitingOrigin = false;
    _store.setDestination(null);
    _store.reset();
    _store.followDevice();
    _refreshOrigin();
  }

  void _setMode(TransportMode mode) {
    if (mode == _store.mode) return;
    _store.update(() => _store.mode = mode);
    if (_calculating || (_store.routes.isNotEmpty && _store.routes.first.mode != mode)) {
      unawaited(_calculate());
    }
  }

  // ---------- Calcul ----------

  Future<void> _calculate() async {
    setState(() => _problem = '');
    if (_store.origin == null || _store.destination == null) {
      final missing = _store.destination == null ? 'planner.missingDestination' : 'planner.missingOrigin';
      _awaitingOrigin = _store.destination != null;
      // Sans position, on attend le GPS ; le message n'apparaît que s'il ne répond pas.
      if (_store.followsDevice && _store.destination != null && _location.error == null) return;
      setState(() => _problem = t(Network.instance.online ? missing : 'error.OFFLINE'));
      return;
    }
    _awaitingOrigin = false;
    final calculation = ++_calculation;
    setState(() => _calculating = true);
    try {
      await _store.calculate();
      if (!mounted) return;
      if (calculation == _calculation && _sheet.isAttached) {
        unawaited(_sheet.animateTo(0.5, duration: const Duration(milliseconds: 300), curve: Curves.easeOut));
      }
    } catch (error) {
      _store.reset();
      if (mounted) setState(() => _problem = I18n.instance.error(ApiError.from(error).code));
    } finally {
      if (mounted && calculation == _calculation) setState(() => _calculating = false);
    }
  }

  Future<void> _start() async {
    final route = _store.selected;
    if (route == null) return;
    // En voiture, on demande d'abord : la personne conduit, ou elle préfère commander un taxi Ouimoon.
    if (route.mode == TransportMode.CAR && Storage.instance.get<bool>('taxi.skip') != true) {
      final choice = await _askTaxi(route);
      if (!mounted || choice == null) return;
      if (choice == _TaxiChoice.order) return _orderTaxi(route);
    }
    if (mounted) context.push('/guidage', extra: route);
  }

  Future<_TaxiChoice?> _askTaxi(RouteInfo route) {
    var dontAsk = false;
    return showPopup<_TaxiChoice>(
      context,
      builder: (context) => StatefulBuilder(
        builder: (context, setLocal) => PopupCard(
          icon: Icons.local_taxi_rounded,
          title: t('taxi.title'),
          text: t('taxi.text', {'place': route.destination.label.split(',').first, 'app': taxiName}),
          content: [
            _TaxiTile(
              icon: Icons.directions_car_rounded,
              title: t('taxi.drive'),
              hint: t('taxi.driveHint'),
              colors: const [Color(0xFFE2FF7A), Color(0xFF4FD08A)],
              onTap: () {
                if (dontAsk) Storage.instance.set('taxi.skip', true);
                Navigator.pop(context, _TaxiChoice.drive);
              },
            ),
            const SizedBox(height: 10),
            _TaxiTile(
              icon: Icons.local_taxi_rounded,
              title: t('taxi.order', {'app': taxiName}),
              hint: t('taxi.orderHint', {'app': taxiName}),
              colors: const [Color(0xFFFCD116), Color(0xFFF2A900)],
              onTap: () => Navigator.pop(context, _TaxiChoice.order),
            ),
            const SizedBox(height: 6),
            CheckboxListTile(
              value: dontAsk,
              onChanged: (value) => setLocal(() => dontAsk = value ?? false),
              controlAffinity: ListTileControlAffinity.leading,
              contentPadding: EdgeInsets.zero,
              dense: true,
              title: Text(t('taxi.dontAsk'), style: const TextStyle(fontSize: 13.5)),
            ),
          ],
          secondary: t('common.cancel'),
          onSecondary: () => Navigator.pop(context),
        ),
      ),
    );
  }

  /// Copie la destination (à coller dans Ouimoon) puis ouvre Ouimoon hors de l'application.
  Future<void> _orderTaxi(RouteInfo route) async {
    final place = route.destination.label;
    await Clipboard.setData(ClipboardData(text: place));
    final link = taxiLink(
      destName: place,
      destLat: route.destination.point.lat,
      destLon: route.destination.point.lon,
      fromLat: route.origin.point.lat,
      fromLon: route.origin.point.lon,
    );
    final opened = await launchUrl(link, mode: LaunchMode.externalApplication).catchError((_) => false);
    if (!opened) {
      Toasts.problem(t('mobile.taxiUnavailable', {'app': taxiName}));
      return;
    }
    Toasts.info(t('taxi.copied', {'place': place, 'app': taxiName}));
  }

  Future<void> _addFavorite() async {
    final place = _store.destination!;
    final detail = place.detail;
    try {
      await Api.instance.post<void>('/favorites', {
        'label': fullName(place),
        'detail': detail != null && detail.length > 255 ? detail.substring(0, 255) : detail,
        'lat': place.lat,
        'lon': place.lon,
      });
      Toasts.success(t('favorites.added'));
    } catch (error) {
      Toasts.error(error);
    }
  }

  // ---------- Carte ----------

  Future<void> _tap(MapPoint point) async {
    if (_picked != null) return setState(() => _picked = null);
    if (!inCameroon(point)) return;
    final place = Place.user(point.name ?? t('planner.pickedPoint'), point);
    setState(() => _picked = place);
    if (point.name != null) return;
    try {
      final json = await Api.instance.get<Json?>('/places/reverse', {
        'lat': point.lat.toStringAsFixed(5),
        'lon': point.lon.toStringAsFixed(5),
        'lang': I18n.instance.lang,
      });
      if (json != null && mounted && identical(_picked, place)) {
        setState(() => _picked = place.named(t('planner.near', {'name': Place.fromJson(json).name})));
      }
    } catch (_) {
      // Le point reste utilisable sans nom.
    }
  }

  void _usePoint(bool asOrigin) {
    final place = _picked!;
    setState(() {
      _picked = null;
      _problem = '';
    });
    if (asOrigin) {
      _store.update(() {
        _store.followsDevice = false;
        _store.origin = place;
      });
      _originPicked(place);
    } else {
      _store.setDestination(place);
      _destinationPicked();
    }
  }

  void _moved(Bounds bounds) {
    unawaited(_loadAlerts(bounds));
    unawaited(_loadPlaces(bounds));
  }

  Future<void> _loadPlaces(Bounds bounds) async {
    if (!Network.instance.online) return;
    // Un peu plus large que l'écran : un petit glissement reste dans la zone connue, sans rappeler le serveur.
    final padded = padBounds(bounds, 0.25);
    final area = detailLevel(padded) != null ? padded : bounds;
    final level = detailLevel(area);
    if (level == null) return;
    final known = _placesCache.find(bounds, level: level);
    if (known != null) {
      if (!identical(known, _publicPlaces)) setState(() => _publicPlaces = known);
      return;
    }
    final request = ++_placesRequest;
    await Future<void>.delayed(const Duration(milliseconds: 400));
    if (request != _placesRequest) return;
    try {
      final list = await Api.instance.get<List<dynamic>>('/places/map', area.toQuery());
      final places = list.cast<Json>().map(Place.fromJson).toList();
      _placesCache.put(area, places, level: level);
      if (request == _placesRequest && mounted) setState(() => _publicPlaces = places);
    } catch (_) {
      // Le fond de carte reste lisible sans ces noms.
    }
  }

  Future<void> _loadAlerts(Bounds bounds) async {
    if (!Features.instance.enabled('REPORTS') || !Network.instance.online) return;
    final known = _alertsCache.find(bounds);
    if (known != null) {
      if (!identical(known, _areaAlerts)) setState(() => _areaAlerts = known);
      return;
    }
    final request = ++_areaRequest;
    await Future<void>.delayed(const Duration(milliseconds: 600));
    if (request != _areaRequest) return;
    final area = padBounds(bounds, 0.3);
    try {
      final list = await Api.instance.get<List<dynamic>>('/alerts', area.toQuery());
      final alerts = list.cast<Json>().map(AlertInfo.fromJson).toList();
      _alertsCache.put(area, alerts);
      if (request == _areaRequest && mounted) setState(() => _areaAlerts = alerts);
    } catch (_) {
      // Les alertes enrichissent la carte ; leur absence ne gêne pas la planification.
    }
  }

  List<AlertInfo> get _alerts {
    final all = [...?_store.selected?.alerts, ..._areaAlerts];
    final seen = <int>{};
    return all.where((a) => seen.add(a.id)).toList();
  }

  Endpoint? _endpoint(Place? place) => place == null ? null : Endpoint(fullName(place), LatLon(place.lat, place.lon));

  // ---------- Textes des trajets ----------

  // Heure d'arrivée si l'on part maintenant : recalculée à chaque affichage, jamais figée à l'heure du calcul.
  String _arrival(RouteInfo route) =>
      I18n.instance.time(DateTime.now().add(Duration(seconds: route.durationS.round())));

  String _mainLandmarks(RouteInfo route) {
    List<String> named(Set<String> categories) =>
        route.landmarks.where((l) => categories.contains(l.category)).map((l) => l.name).toList();
    final cities = named({'CITY'});
    final areas = cities.length > 1 ? cities : named({'CITY', 'NEIGHBORHOOD', 'VILLAGE'});
    if (areas.length > 3) return [areas.first, areas[areas.length ~/ 2], areas.last].join(', ');
    final streets = route.steps.where((s) => s.street != null && !RegExp(r'^Rue \d').hasMatch(s.street!)).toList()
      ..sort((a, b) => b.distanceM.compareTo(a.distanceM));
    return (areas.isNotEmpty ? areas : streets.map((s) => s.street!)).toSet().take(3).join(', ');
  }

  List<String> _traits(RouteInfo route) => [
    if (route.toll) t('route.toll'),
    if (route.highway) t('route.highway'),
    if (route.ferry) t('route.ferry'),
    if (route.roadRating != null)
      t('route.state', {'rating': NumberFormat.decimalPattern(I18n.instance.lang).format(route.roadRating)})
    else
      t('route.stateUnknown'),
  ];

  // ---------- Affichage ----------

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([I18n.instance, Network.instance, Features.instance]),
    builder: (context, _) => _build(context),
  );

  Widget _build(BuildContext context) {
    final palette = Palette.of(context);
    final insets = MediaQuery.paddingOf(context);
    final planning = _store.destination != null || _store.routes.isNotEmpty;
    final saved = !Network.instance.online && _store.routes.isEmpty ? _store.saved() : const <SavedRoutes>[];
    final sheet = planning || saved.isNotEmpty;
    final top = insets.top + (planning ? 150 : 140);
    return Scaffold(
      body: LayoutBuilder(
        builder: (context, box) => _layers(palette, insets, box.maxHeight, planning, saved, sheet, top),
      ),
    );
  }

  Widget _layers(
    Palette palette,
    EdgeInsets insets,
    double height,
    bool planning,
    List<SavedRoutes> saved,
    bool sheet,
    double top,
  ) => Stack(
    children: [
      Positioned.fill(
        child: WakacmMap(
          key: _map,
          routes: _store.routes,
          selectedId: _store.selectedId,
          origin: _endpoint(_store.origin),
          destination: _endpoint(_store.destination),
          alerts: _alerts,
          publicPlaces: _publicPlaces,
          user: _location.position,
          center: _center,
          pin: _picked,
          padding: EdgeInsets.fromLTRB(40, top, 40, sheet ? height * 0.5 : 140),
          onTap: _tap,
          onMoved: _moved,
        ),
      ),
      Positioned(left: 12, right: 12, top: insets.top + 10, child: planning ? _tripCard(palette) : _searchBar(palette)),
      if (!sheet && _picked == null) Positioned(left: 12, right: 12, bottom: 12, child: _statusCard(palette)),
      Positioned(
        right: 14,
        bottom: (sheet ? height * 0.42 + 12 : 120) + 62,
        child: ListenableBuilder(
          listenable: Map3d.instance,
          builder: (context, _) => _MapButton(
            text: Map3d.instance.on ? '2D' : '3D',
            tooltip: t(Map3d.instance.on ? 'mobile.view2d' : 'mobile.view3d'),
            onPressed: Map3d.instance.toggle,
          ),
        ),
      ),
      Positioned(
        right: 14,
        bottom: sheet ? height * 0.42 + 12 : 120,
        child: _MapButton(
          icon: Icons.my_location_rounded,
          tooltip: t('planner.locate'),
          busy: _location.locating,
          onPressed: _locate,
        ),
      ),
      if (sheet && _picked == null) _routesSheet(palette, saved),
      if (_picked != null) Positioned(left: 12, right: 12, bottom: 12, child: _pickedCard(palette, _picked!)),
    ],
  );

  /// Barre « Où souhaitez-vous aller ? » et raccourcis vers les lieux à proximité.
  Widget _searchBar(Palette palette) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Material(
        color: palette.card,
        elevation: 3,
        shadowColor: Colors.black26,
        borderRadius: BorderRadius.circular(28),
        child: InkWell(
          borderRadius: BorderRadius.circular(28),
          onTap: _chooseDestination,
          child: SizedBox(
            height: 56,
            child: Row(
              children: [
                const SizedBox(width: 4),
                IconButton(
                  icon: const Icon(Icons.menu_rounded),
                  color: palette.text,
                  tooltip: t('nav.menu'),
                  onPressed: AppShell.openMenu,
                ),
                Icon(Icons.search_rounded, color: palette.primary),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    t('mobile.whereTo'),
                    style: TextStyle(color: palette.muted, fontSize: 16, fontWeight: FontWeight.w500),
                  ),
                ),
                Container(
                  margin: const EdgeInsets.all(6),
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(color: palette.primary, shape: BoxShape.circle),
                  child: Icon(Icons.near_me_rounded, color: palette.onPrimary, size: 22),
                ),
              ],
            ),
          ),
        ),
      ),
      if (Features.instance.enabled('NEARBY')) ...[
        const SizedBox(height: 10),
        SizedBox(
          height: 40,
          child: ListView(
            scrollDirection: Axis.horizontal,
            children: [
              for (final category in const [
                'PHARMACY',
                'FUEL',
                'HOSPITAL',
                'RESTAURANT',
                'HOTEL',
                'SUPERMARKET',
                'MARKET',
                'SHOP',
              ])
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ActionChip(
                    avatar: Icon(categoryIcon(category), size: 18, color: palette.primary),
                    label: Text(categoryLabel(category)),
                    backgroundColor: palette.card,
                    elevation: 2,
                    shadowColor: Colors.black26,
                    side: BorderSide.none,
                    shape: const StadiumBorder(),
                    onPressed: () => context.push('/a-proximite?categorie=$category'),
                  ),
                ),
            ],
          ),
        ),
      ],
    ],
  );

  /// Départ et destination du trajet en cours, avec inversion et fermeture.
  Widget _tripCard(Palette palette) {
    final origin = _store.origin;
    final originText = _store.followsDevice
        ? (_nearby != null ? '${t('planner.myPosition')} · ${_nearby!.name}' : t('planner.myPosition'))
        : (origin != null ? fullName(origin) : t('planner.originPlaceholder'));
    return Material(
      color: palette.card,
      elevation: 3,
      shadowColor: Colors.black26,
      borderRadius: BorderRadius.circular(20),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(6, 6, 4, 6),
        child: Row(
          children: [
            IconButton(tooltip: t('common.close'), icon: const Icon(Icons.arrow_back_rounded), onPressed: _close),
            Expanded(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  _EndRow(
                    icon: Icons.trip_origin_rounded,
                    color: Palette.green,
                    label: t('planner.origin'),
                    text: originText,
                    muted: origin == null && !_store.followsDevice,
                    onTap: _chooseOrigin,
                  ),
                  Divider(height: 1, indent: 34, color: palette.border),
                  _EndRow(
                    icon: Icons.location_on_rounded,
                    color: Palette.red,
                    label: t('planner.destination'),
                    text: _store.destination != null
                        ? fullName(_store.destination!)
                        : t('planner.destinationPlaceholder'),
                    muted: _store.destination == null,
                    onTap: _chooseDestination,
                  ),
                ],
              ),
            ),
            IconButton(tooltip: t('planner.swap'), icon: const Icon(Icons.swap_vert_rounded), onPressed: _swap),
          ],
        ),
      ),
    );
  }

  /// État de la position (maquette « Départ manuel » quand le GPS est refusé) et astuce de la carte.
  Widget _statusCard(Palette palette) {
    final error = _store.followsDevice ? _locationError : '';
    return Material(
      color: palette.card,
      elevation: 3,
      shadowColor: Colors.black26,
      borderRadius: BorderRadius.circular(18),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
        child: error.isNotEmpty
            ? Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(Icons.location_disabled_rounded, color: Palette.warning),
                      const SizedBox(width: 10),
                      Expanded(child: Text(error)),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      FilledButton.icon(
                        style: FilledButton.styleFrom(minimumSize: const Size(0, 42)),
                        onPressed: _chooseOrigin,
                        icon: const Icon(Icons.edit_location_alt_rounded, size: 20),
                        label: Text(t('planner.origin')),
                      ),
                      OutlinedButton(
                        style: OutlinedButton.styleFrom(minimumSize: const Size(0, 42)),
                        onPressed: _location.error == 'GPS_DENIED' || _location.error == 'GPS_UNAVAILABLE'
                            ? () => _openSettings(permission: _location.error == 'GPS_DENIED')
                            : _locate,
                        child: Text(
                          _location.error == 'GPS_DENIED' || _location.error == 'GPS_UNAVAILABLE'
                              ? t('mobile.gpsSettings')
                              : t('nav.retryGps'),
                        ),
                      ),
                    ],
                  ),
                ],
              )
            : Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    children: [
                      _Dot(waiting: _location.position == null),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          _store.followsDevice ? _locationText : t('map.interactive'),
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    Network.instance.online ? t('planner.tapHint') : t('common.offline'),
                    style: TextStyle(color: palette.muted, fontSize: 13),
                  ),
                ],
              ),
      ),
    );
  }

  Widget _pickedCard(Palette palette, Place place) => Material(
    color: palette.card,
    elevation: 4,
    shadowColor: Colors.black26,
    borderRadius: BorderRadius.circular(18),
    child: Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 8, 14),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              const Icon(Icons.location_on_rounded, color: Palette.red),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  place.name,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
              ),
              IconButton(
                tooltip: t('common.close'),
                icon: const Icon(Icons.close_rounded),
                onPressed: () => setState(() => _picked = null),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Row(
            children: [
              Expanded(
                child: FilledButton.icon(
                  onPressed: () => _usePoint(false),
                  icon: const Icon(Icons.directions_rounded, size: 20),
                  label: Text(t('planner.goHere')),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton(
                  style: OutlinedButton.styleFrom(minimumSize: const Size(0, 54)),
                  onPressed: () => _usePoint(true),
                  child: Text(t('planner.startHere')),
                ),
              ),
              const SizedBox(width: 8),
            ],
          ),
        ],
      ),
    ),
  );

  /// Panneau du bas : mode de transport, calcul, trajets possibles ; sans réseau, les trajets enregistrés.
  Widget _routesSheet(Palette palette, List<SavedRoutes> saved) => DraggableScrollableSheet(
    controller: _sheet,
    initialChildSize: 0.42,
    minChildSize: 0.2,
    maxChildSize: 0.88,
    snap: true,
    snapSizes: const [0.42],
    builder: (context, scroll) => DecoratedBox(
      decoration: BoxDecoration(
        color: palette.card,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
        boxShadow: const [BoxShadow(color: Colors.black26, blurRadius: 16, offset: Offset(0, -2))],
      ),
      child: ListView(
        controller: scroll,
        padding: EdgeInsets.fromLTRB(16, 8, 16, 16 + MediaQuery.paddingOf(context).bottom),
        children: [
          Center(
            child: Container(
              width: 40,
              height: 4,
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(color: palette.border, borderRadius: BorderRadius.circular(2)),
            ),
          ),
          if (_store.destination != null || _store.routes.isNotEmpty) ..._planningContent(palette),
          if (saved.isNotEmpty && _store.routes.isEmpty) ..._savedContent(palette, saved),
        ],
      ),
    ),
  );

  List<Widget> _planningContent(Palette palette) {
    final routes = _store.routes;
    return [
      Text(
        t('planner.mode'),
        style: TextStyle(color: palette.muted, fontWeight: FontWeight.w600, fontSize: 13),
      ),
      const SizedBox(height: 8),
      Row(
        children: [
          for (final mode in TransportMode.values)
            Expanded(
              child: Padding(
                padding: EdgeInsets.only(right: mode == TransportMode.CAR ? 0 : 8),
                child: _ModeButton(mode: mode, selected: _store.mode == mode, onTap: () => _setMode(mode)),
              ),
            ),
        ],
      ),
      const SizedBox(height: 14),
      if (_problem.isNotEmpty) ...[Notice(text: _problem, kind: NoticeKind.warn), const SizedBox(height: 12)],
      if (routes.isEmpty)
        BusyButton(
          label: t(_calculating ? 'planner.calculating' : 'planner.calculate'),
          icon: Icons.near_me_rounded,
          busy: _calculating || (_awaitingOrigin && _store.origin == null && _location.error == null),
          onPressed: _calculate,
        )
      else ...[
        Row(
          children: [
            Expanded(
              child: Text(t('planner.routes'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 17)),
            ),
            if (_calculating)
              const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2))
            else if (routes.length > 1)
              _Badge(t('planner.options', {'n': routes.length})),
          ],
        ),
        const SizedBox(height: 8),
        if (_store.fromStorage) ...[
          Notice(text: t('planner.savedRoute'), icon: Icons.cloud_off_rounded),
          const SizedBox(height: 8),
        ],
        if (_store.avoided > 0) ...[
          Notice(text: t('planner.avoided', {'n': _store.avoided}), icon: Icons.shield_outlined),
          const SizedBox(height: 8),
        ],
        for (final route in routes)
          _RouteTile(
            route: route,
            selected: route.id == _store.selectedId,
            arrival: _arrival(route),
            via: route.id == _store.selectedId ? _mainLandmarks(route) : '',
            traits: route.id == _store.selectedId ? _traits(route) : const [],
            onTap: () => _store.select(route.id),
          ),
        if (_store.mode == TransportMode.BICYCLE) ...[
          const SizedBox(height: 4),
          Notice(text: t('planner.bikeNotice'), kind: NoticeKind.warn),
        ],
        if (_store.mode == TransportMode.MOTORCYCLE) ...[
          const SizedBox(height: 4),
          Notice(text: t('planner.motoNotice'), kind: NoticeKind.warn),
        ],
        const SizedBox(height: 12),
        FilledButton.icon(
          onPressed: _start,
          icon: const Icon(Icons.navigation_rounded),
          label: Text(t('planner.start')),
        ),
        const SizedBox(height: 6),
        Wrap(
          alignment: WrapAlignment.center,
          children: [
            TextButton.icon(
              onPressed: () => _showSteps(_store.selected!),
              icon: const Icon(Icons.format_list_numbered_rounded, size: 20),
              label: Text(t('planner.steps')),
            ),
            if (Features.instance.enabled('FAVORITES') && _store.destination != null)
              TextButton.icon(
                onPressed: _addFavorite,
                icon: const Icon(Icons.favorite_border_rounded, size: 20),
                label: Text(t('favorites.add')),
              ),
          ],
        ),
        const SizedBox(height: 4),
        Text(
          t('planner.noTraffic'),
          textAlign: TextAlign.center,
          style: TextStyle(color: palette.muted, fontSize: 12.5),
        ),
      ],
    ];
  }

  List<Widget> _savedContent(Palette palette, List<SavedRoutes> saved) => [
    Text(t('offline.available'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 17)),
    const SizedBox(height: 8),
    for (final item in saved)
      ListTile(
        contentPadding: EdgeInsets.zero,
        leading: CircleAvatar(
          backgroundColor: palette.primarySoft,
          child: Icon(modeIcons[item.routes.first.mode], color: palette.primary),
        ),
        title: Text(
          shortName(item.routes.first.destination.label),
          style: const TextStyle(fontWeight: FontWeight.w600),
        ),
        subtitle: Text(
          '${t('offline.from', {'name': shortName(item.routes.first.origin.label)})} · '
          '${I18n.instance.distance(item.routes.first.distanceM)}',
        ),
        trailing: Text(I18n.instance.duration(item.routes.first.durationS)),
        onTap: () => _store.openSaved(item),
      ),
  ];

  void _showSteps(RouteInfo route) => showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (context) {
      final palette = Palette.of(context);
      return DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.7,
        maxChildSize: 0.95,
        builder: (context, scroll) => ListView(
          controller: scroll,
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
          children: [
            Text(t('planner.stepsTitle'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
            const SizedBox(height: 4),
            Text(
              '${shortName(route.origin.label)} → ${shortName(route.destination.label)}',
              style: TextStyle(color: palette.muted),
            ),
            const SizedBox(height: 6),
            Row(
              children: [
                Icon(modeIcons[route.mode], size: 18, color: palette.primary),
                const SizedBox(width: 6),
                Text(
                  '${I18n.instance.code('mode', route.mode.name)} · ${I18n.instance.duration(route.durationS)}'
                  ' · ${I18n.instance.distance(route.distanceM)}',
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
              ],
            ),
            const SizedBox(height: 8),
            for (final (index, step) in route.steps.indexed)
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: CircleAvatar(
                  radius: 18,
                  backgroundColor: palette.primarySoft,
                  child: Icon(stepIcon(step.kind), color: palette.primary, size: 20),
                ),
                title: Text(step.instruction),
                subtitle: Text('${index + 1}', style: TextStyle(color: palette.muted, fontSize: 12)),
                trailing: step.distanceM > 0
                    ? Text(I18n.instance.distance(step.distanceM), style: TextStyle(color: palette.muted))
                    : null,
              ),
          ],
        ),
      );
    },
  );
}

class _EndRow extends StatelessWidget {
  const _EndRow({
    required this.icon,
    required this.color,
    required this.label,
    required this.text,
    required this.onTap,
    this.muted = false,
  });

  final IconData icon;
  final Color color;
  final String label;
  final String text;
  final VoidCallback onTap;
  final bool muted;

  @override
  Widget build(BuildContext context) {
    final palette = Palette.of(context);
    return Semantics(
      button: true,
      label: '$label : $text',
      excludeSemantics: true,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(10),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 4),
          child: Row(
            children: [
              Icon(icon, color: color, size: 20),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  text,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: muted ? FontWeight.w400 : FontWeight.w600,
                    color: muted ? palette.muted : palette.text,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ModeButton extends StatelessWidget {
  const _ModeButton({required this.mode, required this.selected, required this.onTap});

  final TransportMode mode;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final palette = Palette.of(context);
    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: selected ? palette.primary : palette.primarySoft,
        borderRadius: BorderRadius.circular(14),
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 10),
            child: Column(
              children: [
                Icon(modeIcons[mode], color: selected ? palette.onPrimary : palette.primary),
                const SizedBox(height: 4),
                Text(
                  I18n.instance.code('mode', mode.name),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                    color: selected ? palette.onPrimary : palette.text,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _RouteTile extends StatelessWidget {
  const _RouteTile({
    required this.route,
    required this.selected,
    required this.arrival,
    required this.via,
    required this.traits,
    required this.onTap,
  });

  final RouteInfo route;
  final bool selected;
  final String arrival;
  final String via;
  final List<String> traits;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final palette = Palette.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: selected ? palette.primarySoft : palette.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: selected ? palette.primary : palette.border, width: selected ? 1.6 : 1),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(route.recommended ? Icons.verified_rounded : Icons.alt_route_rounded, color: palette.primary),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        t(route.recommended ? 'planner.recommended' : 'planner.alternative'),
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${I18n.instance.distance(route.distanceM)} · ${t('planner.arrival', {'time': arrival})}',
                        style: TextStyle(color: palette.muted, fontSize: 13.5),
                      ),
                      if (via.isNotEmpty) ...[
                        const SizedBox(height: 2),
                        Text(
                          t('planner.via', {'names': via}),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(color: palette.muted, fontSize: 13),
                        ),
                      ],
                      if (traits.isNotEmpty || (selected && route.alerts.isNotEmpty)) ...[
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            for (final trait in traits) _Badge(trait),
                            if (route.alerts.isNotEmpty)
                              _Badge(t('route.alerts', {'n': route.alerts.length}), warn: true),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  I18n.instance.duration(route.durationS),
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 17,
                    color: selected ? palette.primary : palette.text,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Badge extends StatelessWidget {
  const _Badge(this.text, {this.warn = false});

  final String text;
  final bool warn;

  @override
  Widget build(BuildContext context) {
    final palette = Palette.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: warn ? Palette.warning.withValues(alpha: 0.14) : palette.background,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: warn ? Palette.warning.withValues(alpha: 0.4) : palette.border),
      ),
      child: Text(
        text,
        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: warn ? Palette.warning : palette.muted),
      ),
    );
  }
}

class _Dot extends StatelessWidget {
  const _Dot({required this.waiting});

  final bool waiting;

  @override
  Widget build(BuildContext context) => Container(
    width: 10,
    height: 10,
    decoration: BoxDecoration(color: waiting ? Palette.warning : Palette.green, shape: BoxShape.circle),
  );
}

class _MapButton extends StatelessWidget {
  const _MapButton({this.icon, this.text, required this.tooltip, required this.onPressed, this.busy = false});

  final IconData? icon;

  /// Libellé court à la place de l'icône (« 3D »).
  final String? text;
  final String tooltip;
  final VoidCallback onPressed;
  final bool busy;

  @override
  Widget build(BuildContext context) {
    final palette = Palette.of(context);
    return Material(
      color: palette.card,
      elevation: 3,
      shadowColor: Colors.black26,
      shape: const CircleBorder(),
      child: IconButton(
        tooltip: tooltip,
        iconSize: 24,
        padding: const EdgeInsets.all(12),
        onPressed: onPressed,
        icon: busy
            ? const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2.4))
            : text != null
            ? SizedBox.square(
                dimension: 24,
                child: Center(
                  child: Text(
                    text!,
                    style: TextStyle(color: palette.primary, fontSize: 15, fontWeight: FontWeight.w900),
                  ),
                ),
              )
            : Icon(icon, color: palette.primary),
      ),
    );
  }
}

enum _TaxiChoice { drive, order }

/// Grand choix de la fenêtre taxi : pastille en dégradé, titre, explication.
class _TaxiTile extends StatelessWidget {
  const _TaxiTile({
    required this.icon,
    required this.title,
    required this.hint,
    required this.colors,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String hint;
  final List<Color> colors;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Material(
      color: Color.alphaBlend(colors.first.withValues(alpha: .10), p.card),
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: colors.first.withValues(alpha: .55)),
          ),
          child: Row(
            children: [
              Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(13),
                  gradient: LinearGradient(colors: colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
                ),
                child: Icon(icon, color: const Color(0xFF101814)),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 2),
                    Text(hint, style: TextStyle(color: p.muted, fontSize: 13)),
                  ],
                ),
              ),
              Icon(Icons.chevron_right_rounded, color: p.muted),
            ],
          ),
        ),
      ),
    );
  }
}
