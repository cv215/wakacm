import 'dart:async';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:maplibre_gl/maplibre_gl.dart';
import 'package:material_ui/material_ui.dart';

import '../core/geo.dart';
import '../core/i18n.dart';
import '../core/location.dart';
import '../core/models.dart';
import '../core/session.dart';
import '../core/storage.dart';
import '../ui/theme.dart';
import 'map_style.dart';

// Carte de l'application, comme `map/map-view.ts` : trajets (sélectionné en plein, alternatives plus pâles), départ,
// arrivée, alertes, position de l'appareil, point touché et grands lieux publics.

/// Point touché, avec le nom du lieu s'il y en a un sous le doigt.
class MapPoint extends LatLon {
  const MapPoint(super.lat, super.lon, [this.name]);
  final String? name;
}

/// Couleur des grands lieux selon leur famille, en thème clair puis sombre.
const _placeColors = {
  'CROSSROADS': ('#1c6b35', '#8fd6a3'),
  'HOSPITAL': ('#c0293f', '#f0909d'),
  'PHARMACY': ('#c0293f', '#f0909d'),
  'FUEL': ('#b0590a', '#f0b27a'),
  'MARKET': ('#8a3fa0', '#d3a3e2'),
  'SUPERMARKET': ('#8a3fa0', '#d3a3e2'),
  'SHOP': ('#8a3fa0', '#d3a3e2'),
  'CHIEFDOM': ('#7a5a12', '#e0c27a'),
  'TRANSPORT': ('#1f5fa8', '#93bdeb'),
  'ADMINISTRATION': ('#46566b', '#b4c2d4'),
};
const _otherPlace = ('#55605a', '#b5c0b8');
const _severe = {'ACCIDENT', 'ROAD_BLOCKED', 'ROAD_IMPASSABLE'};

/// Au-delà de ce zoom, le fond de carte écrit lui-même les commerces ; les carrefours, jamais.
const _tileNamesZoom = 16.0;

/// Les résultats « à proximité » sont regroupés jusqu'à ce zoom ; au-delà, chacun a son nom.
const _clusterUntilZoom = 15.0;

const _yaounde = LatLng(3.8667, 11.5167);

/// Vue en relief (bouton « 3D ») : bâtiments en volume et carte inclinée. Le choix vaut pour toutes les cartes
/// et reste gardé sur le téléphone.
class Map3d extends ChangeNotifier {
  Map3d._();

  static final Map3d instance = Map3d._();

  bool get on => Storage.instance.get<bool>('map3d') ?? false;

  Future<void> toggle() async {
    await Storage.instance.set('map3d', !on);
    notifyListeners();
  }
}

class WakacmMap extends StatefulWidget {
  const WakacmMap({
    super.key,
    this.routes = const [],
    this.selectedId,
    this.origin,
    this.destination,
    this.alerts = const [],
    this.places = const [],
    this.publicPlaces = const [],
    this.user,
    this.center,
    this.area,
    this.pin,
    this.guidance = false,
    this.follow = false,
    this.padding = const EdgeInsets.fromLTRB(48, 120, 48, 120),
    this.onTap,
    this.onMoved,
    this.onDragged,
    this.onExplored,
    this.autoFrame = true,
  });

  final List<RouteInfo> routes;
  final int? selectedId;
  final Endpoint? origin;
  final Endpoint? destination;
  final List<AlertInfo> alerts;

  /// Lieux trouvés (à proximité, favoris) : la carte les cadre.
  final List<Place> places;
  final List<Place> publicPlaces;
  final LivePosition? user;
  final LatLon? center;

  /// Zone à montrer en entier (carte hors connexion) : prioritaire sur [center].
  final Bounds? area;
  final LatLon? pin;
  final bool guidance;

  /// La carte suit la position (guidage), jusqu'à ce que la personne la déplace.
  final bool follow;

  /// Place occupée par les panneaux posés sur la carte : le cadrage en tient compte.
  final EdgeInsets padding;
  final ValueChanged<MapPoint>? onTap;
  final ValueChanged<Bounds>? onMoved;
  final VoidCallback? onDragged;

  /// Fin d'un déplacement fait par la personne (glisser, pincer), pas par un cadrage automatique.
  final ValueChanged<Bounds>? onExplored;

  /// Faux : la carte garde son cadrage quand les lieux changent (recherche lancée depuis la zone regardée).
  final bool autoFrame;

  @override
  State<WakacmMap> createState() => WakacmMapState();
}

class WakacmMapState extends State<WakacmMap> {
  MapLibreMapController? _map;

  /// Le déplacement en cours vient d'un geste de la personne.
  bool _gesture = false;
  String? _style;
  String? _styleKey;
  bool _failed = false;
  bool _ready = false;
  List<String> _poiLayers = const [];

  bool get _dark => ThemeController.instance.dark;

  @override
  void initState() {
    super.initState();
    _loadStyle();
    ThemeController.instance.addListener(_loadStyle);
    I18n.instance.addListener(_loadStyle);
    Map3d.instance.addListener(_relief);
  }

  @override
  void dispose() {
    ThemeController.instance.removeListener(_loadStyle);
    I18n.instance.removeListener(_loadStyle);
    Map3d.instance.removeListener(_relief);
    super.dispose();
  }

  /// Passe de la vue à plat à la vue 3D (et inversement) : bâtiments en volume, carte inclinée, zoom de quartier.
  Future<void> _relief({bool animate = true}) async {
    final map = _map;
    if (map == null || !_ready) return;
    final on = Map3d.instance.on;
    if (mounted) setState(() {});
    try {
      await map.setLayerVisibility('building-3d', on);
    } catch (_) {
      // Style de secours sans bâtiments : seule l'inclinaison change.
    }
    if (!animate || widget.follow) return;
    final camera = map.cameraPosition;
    if (camera == null) return;
    await map.animateCamera(
      CameraUpdate.newCameraPosition(
        CameraPosition(
          target: camera.target,
          zoom: on ? math.max(camera.zoom, 16) : camera.zoom,
          bearing: on ? camera.bearing : 0,
          tilt: on ? 60 : 0,
        ),
      ),
      duration: const Duration(milliseconds: 900),
    );
  }

  Future<void> _loadStyle() async {
    final key = '$_dark${I18n.instance.lang}';
    if (key == _styleKey) return;
    _styleKey = key;
    final style = await loadMapStyle(dark: _dark, lang: I18n.instance.lang);
    if (!mounted || key != _styleKey) return;
    _poiLayers = style == null ? const [] : RegExp(r'"id":"(poi[^"]*)"').allMatches(style).map((m) => m[1]!).toList();
    final next = style ?? blankStyle(_dark);
    setState(() => _failed = style == null);
    if (_style == null) {
      setState(() => _style = next);
    } else {
      _ready = false;
      await _map?.setStyle(next);
    }
  }

  @override
  void didUpdateWidget(WakacmMap oldWidget) {
    super.didUpdateWidget(oldWidget);
    final old = oldWidget;
    if (!_ready) return;
    _draw();
    final framed =
        !identical(old.routes, widget.routes) ||
        old.center != widget.center ||
        old.area != widget.area ||
        !identical(old.places, widget.places) ||
        old.destination?.point != widget.destination?.point;
    if (widget.follow && widget.user != null) {
      if (old.user != widget.user || !old.follow) _followUser();
    } else if (framed && widget.autoFrame) {
      frame();
    }
  }

  Future<void> _styleLoaded() async {
    final map = _map;
    if (map == null) return;
    await _addLayers(map);
    _ready = true;
    await _relief(animate: false);
    await _draw();
    if (widget.follow && widget.user != null) {
      _followUser();
    } else {
      frame();
    }
  }

  /// Cadre la carte sur les trajets, les lieux trouvés, ou le point central demandé.
  Future<void> frame() async {
    final map = _map;
    if (map == null) return;
    final area = widget.area;
    if (area != null) {
      final p = widget.padding;
      await map.animateCamera(
        CameraUpdate.newLatLngBounds(
          LatLngBounds(southwest: LatLng(area.south, area.west), northeast: LatLng(area.north, area.east)),
          left: p.left,
          top: p.top,
          right: p.right,
          bottom: p.bottom,
        ),
        duration: const Duration(milliseconds: 900),
      );
      return;
    }
    final points = <LatLon>[
      for (final route in widget.routes) ...decodeShape(route.shape),
      ...widget.places,
      if (widget.origin != null) widget.origin!.point,
      if (widget.destination != null) widget.destination!.point,
    ];
    final center = widget.center;
    if (points.length > 1) {
      var south = 90.0, west = 180.0, north = -90.0, east = -180.0;
      for (final p in points) {
        south = math.min(south, p.lat);
        north = math.max(north, p.lat);
        west = math.min(west, p.lon);
        east = math.max(east, p.lon);
      }
      // Deux points presque confondus : on garde un zoom de rue plutôt qu'un zoom extrême.
      if (north - south < 0.002 && east - west < 0.002) {
        await map.animateCamera(
          CameraUpdate.newLatLngZoom(LatLng((north + south) / 2, (east + west) / 2), 16),
          duration: const Duration(milliseconds: 800),
        );
        return;
      }
      final p = widget.padding;
      await map.animateCamera(
        CameraUpdate.newLatLngBounds(
          LatLngBounds(southwest: LatLng(south, west), northeast: LatLng(north, east)),
          left: p.left,
          top: p.top,
          right: p.right,
          bottom: p.bottom,
        ),
        duration: const Duration(milliseconds: 900),
      );
    } else if (points.length == 1 || center != null) {
      final target = points.isNotEmpty ? points.first : center!;
      await map.animateCamera(
        CameraUpdate.newLatLngZoom(LatLng(target.lat, target.lon), 14.5),
        duration: const Duration(milliseconds: 800),
      );
    }
  }

  /// Montre un lieu de près (étape d'un trajet, point touché).
  Future<void> show(LatLon point, {double zoom = 15.5}) async => _map?.animateCamera(
    CameraUpdate.newLatLngZoom(LatLng(point.lat, point.lon), zoom),
    duration: const Duration(milliseconds: 700),
  );

  Future<void> zoom(bool closer) async => _map?.animateCamera(
    closer ? CameraUpdate.zoomIn() : CameraUpdate.zoomOut(),
    duration: const Duration(milliseconds: 300),
  );

  void _followUser() {
    final user = widget.user!;
    _map?.animateCamera(
      CameraUpdate.newCameraPosition(
        CameraPosition(target: LatLng(user.lat, user.lon), zoom: 17, bearing: user.heading ?? 0, tilt: 45),
      ),
      duration: const Duration(milliseconds: 900),
    );
  }

  Future<void> _addLayers(MapLibreMapController map) async {
    const empty = {'type': 'FeatureCollection', 'features': <Object>[]};
    // lineMetrics : le tracé choisi peut être peint en dégradé du départ à l'arrivée.
    await map.addSource('routes', const GeojsonSourceProperties(data: empty, lineMetrics: true));
    for (final id in ['labels', 'ends', 'alerts', 'public-places', 'user']) {
      await map.addGeoJsonSource(id, empty);
    }
    // Résultats « à proximité » : regroupés en pastilles chiffrées tant qu'ils se chevauchent (clustering).
    await map.addSource(
      'found',
      const GeojsonSourceProperties(data: empty, cluster: true, clusterRadius: 44, clusterMaxZoom: _clusterUntilZoom),
    );
    final halo = _dark ? '#151d19' : '#ffffff';
    final casing = _dark ? '#0b110e' : '#ffffff';
    List<Object> width(double low, double high) => [
      'interpolate',
      ['linear'],
      ['zoom'],
      10,
      low,
      17,
      high,
    ];
    Future<void> line(
      String id,
      bool selected,
      Object w, {
      String? color,
      Object? gradient,
      double? blur,
      double? opacity,
    }) => map.addLineLayer(
      'routes',
      id,
      LineLayerProperties(
        lineColor: color,
        lineGradient: gradient,
        lineBlur: blur,
        lineOpacity: opacity,
        lineWidth: w,
        lineCap: 'round',
        lineJoin: 'round',
      ),
      filter: [
        '==',
        ['get', 'selected'],
        selected,
      ],
      enableInteraction: false,
    );
    // Mêmes couleurs que le site (vert du drapeau) : halo lumineux, liseré, puis dégradé du départ à l'arrivée.
    final (start, end) = _dark ? ('#6ff0c6', '#2fc496') : ('#00b386', '#00664f');
    await line('route-alt-casing', false, width(5, 11), color: casing);
    await line('route-alt', false, width(3, 7), color: _dark ? '#2f7f69' : '#8cc2b2', opacity: 0.9);
    await line('route-glow', true, width(14, 30), color: start, blur: 8, opacity: 0.35);
    await line('route-casing', true, width(8, 16), color: casing);
    await line(
      'route-main',
      true,
      width(5, 11),
      gradient: [
        'interpolate',
        ['linear'],
        ['line-progress'],
        0,
        start,
        1,
        end,
      ],
    );

    Future<void> places(String id, Object filter, double maxzoom, [String source = 'public-places']) =>
        map.addSymbolLayer(
          source,
          id,
          SymbolLayerProperties(
            textField: [
              'concat',
              '●\n',
              ['get', 'name'],
            ],
            textFont: ['Noto Sans Bold'],
            textSize: 11.5,
            textMaxWidth: 9,
            textLineHeight: 1.1,
            symbolSortKey: ['get', 'rank'],
            textPadding: 6,
            textColor: ['get', 'color'],
            textHaloColor: halo,
            textHaloWidth: 1.5,
          ),
          filter: filter,
          maxzoom: maxzoom,
          enableInteraction: false,
        );
    await places('public-crossroads', [
      '==',
      ['get', 'type'],
      'CROSSROADS',
    ], 24);
    await places('public-others', [
      'all',
      [
        '!=',
        ['get', 'type'],
        'CROSSROADS',
      ],
      [
        '!=',
        ['get', 'found'],
        true,
      ],
    ], _tileNamesZoom);
    // Résultats d'une recherche « à proximité » : visibles à tous les zooms, regroupés quand ils sont serrés.
    await places(
      'found-places',
      [
        '!',
        ['has', 'point_count'],
      ],
      24,
      'found',
    );
    await map.addCircleLayer(
      'found',
      'found-clusters',
      const CircleLayerProperties(
        circleRadius: [
          'step',
          ['get', 'point_count'],
          16,
          10,
          21,
        ],
        circleColor: [
          'step',
          ['get', 'point_count'],
          '#007a5e',
          10,
          '#ce1126',
        ],
        circleStrokeColor: '#ffffff',
        circleStrokeWidth: 3,
      ),
      filter: ['has', 'point_count'],
      enableInteraction: false,
    );
    await map.addSymbolLayer(
      'found',
      'found-count',
      const SymbolLayerProperties(
        textField: ['get', 'point_count_abbreviated'],
        textFont: ['Noto Sans Bold'],
        textSize: 13,
        textColor: '#ffffff',
        textAllowOverlap: true,
        textIgnorePlacement: true,
      ),
      filter: ['has', 'point_count'],
      enableInteraction: false,
    );

    await map.addCircleLayer(
      'alerts',
      'alerts',
      CircleLayerProperties(
        circleRadius: 9,
        circleColor: [
          'case',
          ['get', 'severe'],
          '#d93636',
          '#e08a00',
        ],
        circleStrokeColor: '#ffffff',
        circleStrokeWidth: 2.5,
      ),
      enableInteraction: false,
    );
    await map.addSymbolLayer(
      'alerts',
      'alerts-mark',
      const SymbolLayerProperties(
        textField: '!',
        textFont: ['Noto Sans Bold'],
        textSize: 13,
        textColor: '#ffffff',
        textAllowOverlap: true,
        textIgnorePlacement: true,
      ),
      enableInteraction: false,
    );

    // Départ (vert), arrivée (rouge, plus grande), point touché (rouge) et leurs noms.
    await map.addCircleLayer(
      'ends',
      'ends',
      CircleLayerProperties(
        circleRadius: [
          'match',
          ['get', 'kind'],
          'origin',
          7,
          9,
        ],
        circleColor: [
          'match',
          ['get', 'kind'],
          'origin',
          '#1e8e3e',
          '#ce1126',
        ],
        circleStrokeColor: '#ffffff',
        circleStrokeWidth: 3,
      ),
      enableInteraction: false,
    );
    await map.addSymbolLayer(
      'labels',
      'labels',
      SymbolLayerProperties(
        textField: ['get', 'text'],
        textFont: ['Noto Sans Bold'],
        textSize: 12.5,
        textMaxWidth: 12,
        textAnchor: ['get', 'anchor'],
        textOffset: ['get', 'offset'],
        textColor: _dark ? '#e8eee9' : '#14221a',
        textHaloColor: halo,
        textHaloWidth: 2,
        textAllowOverlap: true,
      ),
      enableInteraction: false,
    );

    // Position de l'appareil : halo de précision et point bleu.
    await map.addCircleLayer(
      'user',
      'user-accuracy',
      const CircleLayerProperties(
        circleRadius: ['get', 'halo'],
        circleColor: '#1f5fa8',
        circleOpacity: 0.12,
        circleStrokeWidth: 0,
      ),
      enableInteraction: false,
    );
    await map.addCircleLayer(
      'user',
      'user-dot',
      const CircleLayerProperties(
        circleRadius: 8,
        circleColor: '#1f5fa8',
        circleStrokeColor: '#ffffff',
        circleStrokeWidth: 3,
      ),
      filter: [
        '!=',
        ['get', 'star'],
        true,
      ],
      enableInteraction: false,
    );
    // Pendant le guidage, la personne est une grande étoile jaune, bien visible sur le tracé vert.
    await map.addImage('user-star', await _starImage());
    await map.addSymbolLayer(
      'user',
      'user-star',
      const SymbolLayerProperties(
        iconImage: 'user-star',
        iconSize: 1,
        iconAllowOverlap: true,
        iconIgnorePlacement: true,
        iconPitchAlignment: 'viewport',
      ),
      filter: [
        '==',
        ['get', 'star'],
        true,
      ],
      enableInteraction: false,
    );
    // Sens de la marche pendant le guidage : une flèche blanche dans le point.
    await map.addSymbolLayer(
      'user',
      'user-heading',
      const SymbolLayerProperties(
        textField: '▲',
        textFont: ['Noto Sans Bold'],
        textSize: 10,
        textColor: '#ffffff',
        textRotate: ['get', 'heading'],
        textRotationAlignment: 'map',
        textAllowOverlap: true,
        textIgnorePlacement: true,
      ),
      filter: ['has', 'heading'],
      enableInteraction: false,
    );
  }

  Map<String, dynamic> _collection(Iterable<Map<String, dynamic>> features) => {
    'type': 'FeatureCollection',
    'features': features.toList(),
  };

  Map<String, dynamic> _point(LatLon p, Map<String, dynamic> properties) => {
    'type': 'Feature',
    'properties': properties,
    'geometry': {
      'type': 'Point',
      'coordinates': [p.lon, p.lat],
    },
  };

  Future<void> _draw() async {
    final map = _map;
    if (map == null || !_ready) return;
    final w = widget;
    final lines = [for (final r in w.routes) (route: r, coords: decodeShape(r.shape))];
    // La ligne sélectionnée est ajoutée en dernier : elle passe au-dessus des alternatives.
    lines.sort((a, b) => (a.route.id == w.selectedId ? 1 : 0) - (b.route.id == w.selectedId ? 1 : 0));
    try {
      await map.setGeoJsonSource(
        'routes',
        _collection([
          for (final line in lines)
            {
              'type': 'Feature',
              'properties': {'id': line.route.id, 'selected': line.route.id == w.selectedId},
              'geometry': {
                'type': 'LineString',
                'coordinates': [
                  for (final c in line.coords) [c.lon, c.lat],
                ],
              },
            },
        ]),
      );
      final selected = lines.where((l) => l.route.id == w.selectedId).firstOrNull;
      await map.setGeoJsonSource(
        'ends',
        _collection([
          if (w.origin != null && !w.guidance) _point(w.origin!.point, {'kind': 'origin'}),
          if (w.destination != null) _point(w.destination!.point, {'kind': 'destination'}),
          if (w.pin != null) _point(w.pin!, {'kind': 'pin'}),
        ]),
      );
      await map.setGeoJsonSource(
        'labels',
        _collection([
          if (w.origin != null && !w.guidance)
            _point(w.origin!.point, {
              'text': shortName(w.origin!.label),
              'anchor': 'top',
              'offset': [0, 0.9],
            }),
          if (w.destination != null)
            _point(w.destination!.point, {
              'text': shortName(w.destination!.label),
              'anchor': 'bottom',
              'offset': [0, -1],
            }),
          if (selected != null && !w.guidance && selected.coords.isNotEmpty)
            _point(selected.coords[(selected.coords.length * 0.55).floor()], {
              'text': I18n.instance.duration(selected.route.durationS),
              'anchor': 'left',
              'offset': [1, 0],
            }),
        ]),
      );
      await map.setGeoJsonSource(
        'alerts',
        _collection([
          for (final a in w.alerts) _point(a, {'severe': _severe.contains(a.type)}),
        ]),
      );
      final dark = _dark;
      String color(Place place) =>
          dark ? (_placeColors[place.type] ?? _otherPlace).$2 : (_placeColors[place.type] ?? _otherPlace).$1;
      await map.setGeoJsonSource(
        'found',
        _collection([
          for (final (rank, place) in w.places.indexed)
            _point(place, {'name': place.name, 'type': place.type, 'rank': rank, 'color': color(place)}),
        ]),
      );
      await map.setGeoJsonSource(
        'public-places',
        _collection([
          for (final (rank, place) in w.publicPlaces.indexed)
            _point(place, {'name': place.name, 'type': place.type, 'rank': rank, 'color': color(place)}),
        ]),
      );
      final user = w.user;
      await map.setGeoJsonSource(
        'user',
        _collection([
          if (user != null) _point(user, {'halo': await _accuracyPixels(user), if (w.guidance) 'star': true}),
        ]),
      );
    } catch (_) {
      // Style en cours de remplacement (thème, langue) : le dessin reprendra au chargement suivant.
    }
  }

  /// Étoile jaune de la position pendant le guidage : environ 46 points de large, nette sur tous les écrans.
  static Future<Uint8List> _starImage() async {
    final ratio = ui.PlatformDispatcher.instance.views.first.devicePixelRatio;
    final size = (46 * ratio).roundToDouble();
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder);
    final center = Offset(size / 2, size / 2);
    final outer = size * 0.44, inner = outer * 0.48;
    final star = Path();
    for (var i = 0; i < 10; i++) {
      final radius = i.isEven ? outer : inner;
      final angle = -math.pi / 2 + i * math.pi / 5;
      final point = center + Offset(math.cos(angle) * radius, math.sin(angle) * radius);
      i == 0 ? star.moveTo(point.dx, point.dy) : star.lineTo(point.dx, point.dy);
    }
    star.close();
    canvas.drawPath(
      star.shift(Offset(0, size * 0.03)),
      Paint()
        ..color = const Color(0x55000000)
        ..maskFilter = MaskFilter.blur(BlurStyle.normal, size * 0.03),
    );
    canvas.drawPath(
      star,
      Paint()
        ..color = Colors.white
        ..style = PaintingStyle.stroke
        ..strokeWidth = size * 0.09
        ..strokeJoin = StrokeJoin.round,
    );
    canvas.drawPath(
      star,
      Paint()
        ..shader = ui.Gradient.linear(Offset(0, size * 0.1), Offset(0, size * 0.9), const [
          Color(0xFFFFE45C),
          Color(0xFFFFB300),
        ]),
    );
    canvas.drawPath(
      star,
      Paint()
        ..color = const Color(0xFFB26A00)
        ..style = PaintingStyle.stroke
        ..strokeWidth = size * 0.03
        ..strokeJoin = StrokeJoin.round,
    );
    final image = await recorder.endRecording().toImage(size.toInt(), size.toInt());
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    return bytes!.buffer.asUint8List();
  }

  /// Rayon du halo de précision en pixels, au zoom courant.
  Future<double> _accuracyPixels(LivePosition user) async {
    final zoom = _map?.cameraPosition?.zoom ?? 15;
    final metersPerPixel = 156543.03392 * math.cos(user.lat * math.pi / 180) / math.pow(2, zoom);
    return (user.accuracy / metersPerPixel).clamp(10, 120).toDouble();
  }

  Future<void> _click(math.Point<double> point, LatLng at) async {
    final onTap = widget.onTap;
    final map = _map;
    if (onTap == null || map == null) return;
    String? name;
    var lat = at.latitude, lon = at.longitude;
    try {
      // Un doigt couvre bien plus qu'un pixel.
      const reach = 14.0;
      final found = await map.queryRenderedFeaturesInRect(
        Rect.fromLTRB(point.x - reach, point.y - reach, point.x + reach, point.y + reach),
        ['found-clusters', 'found-places', 'public-crossroads', 'public-others', ..._poiLayers],
        null,
      );
      for (final feature in found.cast<Map>()) {
        // Pastille de regroupement : on rapproche la carte jusqu'à ce que ses lieux se séparent.
        final clusterId = (feature['properties'] as Map?)?['cluster_id'];
        if (clusterId is num) {
          final c = ((feature['geometry'] as Map)['coordinates'] as List).cast<num>();
          final zoom = await map.getClusterExpansionZoom('found', clusterId.toInt());
          await map.animateCamera(
            CameraUpdate.newLatLngZoom(LatLng(c[1].toDouble(), c[0].toDouble()), zoom.toDouble() + 0.5),
            duration: const Duration(milliseconds: 500),
          );
          return;
        }
        final geometry = feature['geometry'] as Map?;
        final properties = feature['properties'] as Map?;
        final featureName = properties?['name'] ?? properties?['name:${I18n.instance.lang}'];
        if (geometry?['type'] == 'Point' && featureName is String && featureName.isNotEmpty) {
          final c = (geometry!['coordinates'] as List).cast<num>();
          lon = c[0].toDouble();
          lat = c[1].toDouble();
          name = featureName;
          break;
        }
      }
    } catch (_) {
      // Sans nom, le point touché reste utilisable.
    }
    onTap(MapPoint(lat, lon, name));
  }

  Future<void> _idle() async {
    final map = _map;
    final byUser = _gesture;
    _gesture = false;
    if (map == null || (widget.onMoved == null && widget.onExplored == null)) return;
    try {
      final region = await map.getVisibleRegion();
      final bounds = Bounds(
        region.southwest.latitude,
        region.southwest.longitude,
        region.northeast.latitude,
        region.northeast.longitude,
      );
      widget.onMoved?.call(bounds);
      if (byUser) widget.onExplored?.call(bounds);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final palette = Palette.of(context);
    final style = _style;
    final start = widget.center ?? widget.user;
    return Stack(
      fit: StackFit.expand,
      children: [
        ColoredBox(color: _dark ? const Color(0xFF151D19) : const Color(0xFFF5F4EF)),
        if (style != null)
          MapLibreMap(
            styleString: style,
            initialCameraPosition: CameraPosition(
              target: start != null ? LatLng(start.lat, start.lon) : _yaounde,
              zoom: start != null ? 14.5 : 11.5,
            ),
            cameraTargetBounds: CameraTargetBounds(
              LatLngBounds(
                southwest: LatLng(cameroon.south - 2, cameroon.west - 3),
                northeast: LatLng(cameroon.north + 2, cameroon.east + 3),
              ),
            ),
            minMaxZoomPreference: const MinMaxZoomPreference(5, 19),
            trackCameraPosition: true,
            // Pendant le guidage, la carte suit le cap : la boussole serait cachée sous le bandeau.
            compassEnabled: !widget.guidance,
            compassViewPosition: CompassViewPosition.topRight,
            compassViewMargins: const math.Point(16, 140),
            attributionButtonPosition: AttributionButtonPosition.bottomLeft,
            attributionButtonMargins: const math.Point(8, 8),
            rotateGesturesEnabled: true,
            tiltGesturesEnabled: Map3d.instance.on,
            onMapCreated: (controller) => _map = controller,
            onStyleLoadedCallback: () => unawaited(_styleLoaded()),
            onMapClick: (point, at) => unawaited(_click(point, at)),
            onCameraIdle: () => unawaited(_idle()),
            onCameraMoveStarted: (reason) {
              if (reason != CameraMoveReason.gesture) return;
              _gesture = true;
              widget.onDragged?.call();
            },
          ),
        if (_failed)
          Positioned(
            left: 16,
            right: 16,
            top: MediaQuery.paddingOf(context).top + 130,
            child: Material(
              color: palette.card,
              borderRadius: BorderRadius.circular(12),
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Row(
                  children: [
                    const Icon(Icons.cloud_off_rounded, color: Palette.warning),
                    const SizedBox(width: 10),
                    Expanded(child: Text(t('map.unavailable'))),
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }
}
