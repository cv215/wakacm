import 'dart:async';
import 'dart:math' as math;

import 'package:go_router/go_router.dart';
import 'package:maplibre_gl/maplibre_gl.dart' hide Error;
import 'package:maplibre_gl/maplibre_gl.dart' as ml show Error;
import 'package:material_ui/material_ui.dart';

import '../config.dart';
import '../core/api.dart';
import '../core/geo.dart';
import '../core/i18n.dart';
import '../core/models.dart';
import '../core/network.dart';
import '../core/session.dart';
import '../planner/planner_store.dart';
import '../planner/wakacm_map.dart';
import '../ui/icons.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

const _cityHalfSide = 0.11;
const _regionMargin = 0.6;
const _minZoom = 5;
const _maxZoom = 14;

/// Taille moyenne d'une tuile, pour l'estimation affichée (même valeur que le site).
const _tileBytes = 18000;

class _City {
  _City.fromJson(Json j)
    : id = (j['id'] as num).toInt(),
      regionId = (j['regionId'] as num?)?.toInt(),
      name = j['name'] as String? ?? '',
      lat = (j['lat'] as num).toDouble(),
      lon = (j['lon'] as num).toDouble();
  final int id;
  final int? regionId;
  final String name;
  final double lat;
  final double lon;
}

class _Region {
  _Region.fromJson(Json j) : id = (j['id'] as num).toInt(), name = j['name'] as String? ?? '';
  final int id;
  final String name;
}

/// Nombre de tuiles d'une zone à un niveau de zoom (tuiles « slippy map »).
int _tilesAt(Bounds b, int zoom) {
  final n = 1 << zoom;
  int x(double lon) => ((lon + 180) / 360 * n).floor().clamp(0, n - 1);
  int y(double lat) {
    final rad = lat * math.pi / 180;
    return ((1 - math.log(math.tan(rad) + 1 / math.cos(rad)) / math.pi) / 2 * n).floor().clamp(0, n - 1);
  }

  return (x(b.east) - x(b.west) + 1) * (y(b.south) - y(b.north) + 1);
}

/// Zoom le plus fin possible sans dépasser la limite de tuiles, comme `planDownload` du site.
({int tiles, int maxZoom}) _plan(Bounds bounds, int maxTiles) {
  var tiles = 0;
  var maxZoom = _minZoom - 1;
  for (var zoom = _minZoom; zoom <= _maxZoom; zoom++) {
    final level = _tilesAt(bounds, zoom);
    if (tiles + level > maxTiles) break;
    tiles += level;
    maxZoom = zoom;
  }
  return (tiles: tiles, maxZoom: maxZoom);
}

/// Cartes hors connexion, comme `map/offline.page.ts` : zones téléchargées par MapLibre sur le téléphone et
/// itinéraires enregistrés.
class OfflineScreen extends StatefulWidget {
  const OfflineScreen({super.key});

  @override
  State<OfflineScreen> createState() => _OfflineScreenState();
}

class _OfflineScreenState extends State<OfflineScreen> {
  String _scope = 'city';
  List<_City> _cities = const [];
  List<_Region> _regions = const [];
  int? _cityId;
  int? _regionId;
  Bounds? _view;
  List<OfflineRegion> _zones = const [];
  double? _progress;
  bool _downloading = false;

  int get _maxTiles => Features.instance.config('OFFLINE_MAPS', 'maxTiles', 3000).toInt();

  @override
  void initState() {
    super.initState();
    _load();
    _refreshZones();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        Api.instance.get<List<dynamic>>('/geography/cities'),
        Api.instance.get<List<dynamic>>('/geography/regions'),
      ]);
      if (!mounted) return;
      final cities = results[0].cast<Json>().map(_City.fromJson).toList();
      final regions = results[1].cast<Json>().map(_Region.fromJson).toList();
      setState(() {
        _cities = cities;
        _regions = regions;
        _cityId = (cities.where((c) => c.name == 'Yaoundé').firstOrNull ?? cities.firstOrNull)?.id;
        _regionId = regions.firstOrNull?.id;
      });
    } catch (error) {
      Toasts.error(error);
    }
  }

  Future<void> _refreshZones() async {
    try {
      final zones = await getListOfRegions();
      if (mounted) setState(() => _zones = zones);
    } catch (_) {
      // La liste reste vide : rien n'est encore enregistré.
    }
  }

  List<_City> get _selectedCities => _scope == 'city'
      ? _cities.where((c) => c.id == _cityId).toList()
      : _cities.where((c) => c.regionId == _regionId).toList();

  Bounds? get _bounds {
    if (_scope == 'custom') return _view;
    final cities = _selectedCities;
    if (cities.isEmpty) return null;
    final margin = _scope == 'city' ? _cityHalfSide : _regionMargin;
    return Bounds(
      cities.map((c) => c.lat).reduce(math.min) - margin,
      cities.map((c) => c.lon).reduce(math.min) - margin,
      cities.map((c) => c.lat).reduce(math.max) + margin,
      cities.map((c) => c.lon).reduce(math.max) + margin,
    );
  }

  String _zoneName() => switch (_scope) {
    'city' => _cities.firstWhere((c) => c.id == _cityId).name,
    'region' => _regions.firstWhere((r) => r.id == _regionId).name,
    _ => t('offline.customName', {'date': I18n.instance.dateTime(DateTime.now())}),
  };

  String _size(num bytes) => '${math.max(1, (bytes / 1e6).round())} ${I18n.instance.lang == 'fr' ? 'Mo' : 'MB'}';

  Future<void> _download() async {
    final bounds = _bounds!;
    final plan = _plan(bounds, _maxTiles);
    final name = _zoneName();
    setState(() {
      _downloading = true;
      _progress = 0;
    });
    try {
      await setOfflineTileCountLimit(math.max(6000, plan.tiles * 4));
      var failed = false;
      final done = Completer<void>();
      await downloadOfflineRegion(
        OfflineRegionDefinition(
          bounds: LatLngBounds(
            southwest: LatLng(bounds.south, bounds.west),
            northeast: LatLng(bounds.north, bounds.east),
          ),
          mapStyleUrl: mapStyleUrl,
          minZoom: _minZoom.toDouble(),
          maxZoom: plan.maxZoom.toDouble(),
        ),
        metadata: {'name': name, 'savedAt': DateTime.now().toUtc().toIso8601String(), 'tiles': plan.tiles},
        onEvent: (event) {
          if (event is InProgress) {
            if (mounted) setState(() => _progress = event.progress / 100);
          } else if (event is Success) {
            if (!done.isCompleted) done.complete();
          } else if (event is ml.Error) {
            failed = true;
            if (!done.isCompleted) done.complete();
          }
        },
      );
      await done.future;
      if (failed) throw StateError('download');
      Toasts.success(t('offline.done', {'name': name}));
      // Statistique côté serveur : un échec n'empêche pas d'utiliser la zone.
      try {
        await Api.instance.post<void>('/offline-maps', {
          'name': name,
          'south': bounds.south,
          'west': bounds.west,
          'north': bounds.north,
          'east': bounds.east,
          'tileCount': math.max(1, plan.tiles),
        });
      } catch (_) {}
    } catch (_) {
      Toasts.info(t('offline.failed'));
    } finally {
      if (mounted) {
        setState(() {
          _downloading = false;
          _progress = null;
        });
      }
      await _refreshZones();
    }
  }

  Future<void> _remove(OfflineRegion zone) async {
    final ok = await confirmAction(
      context,
      title: t('common.delete'),
      text: t('mobile.removeZone', {'name': '${zone.metadata['name'] ?? ''}'}),
      action: t('common.delete'),
    );
    if (!ok) return;
    try {
      await deleteOfflineRegion(zone.id);
    } finally {
      await _refreshZones();
    }
  }

  /// « Ma position » est enregistrée dans la langue du moment : on l'affiche dans la langue actuelle.
  String _label(String label) =>
      const {'Ma position', 'My position'}.contains(label.trim()) ? t('planner.myPosition') : shortName(label);

  void _open(SavedRoutes item) {
    PlannerStore.instance.openSaved(item);
    context.go('/planificateur');
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([I18n.instance, Network.instance]),
    builder: (context, _) {
      final p = Palette.of(context);
      final bounds = _bounds;
      final plan = bounds == null ? null : _plan(bounds, _maxTiles);
      final center = _selectedCities.firstOrNull;
      final saved = PlannerStore.instance.saved();
      return Scaffold(
        appBar: AppBar(title: Text(t('nav.offline'))),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
          children: [
            PageIntro(t('offline.text')),
            SectionTitle(t('offline.download')),
            Wrap(
              spacing: 8,
              children: [
                for (final scope in ['city', 'region', 'custom'])
                  ChoiceChip(
                    label: Text(t('offline.scope.$scope')),
                    selected: _scope == scope,
                    showCheckmark: false,
                    onSelected: (_) => setState(() => _scope = scope),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            if (_scope == 'city' && _cities.isNotEmpty)
              DropdownButtonFormField<int>(
                initialValue: _cityId,
                isExpanded: true,
                decoration: InputDecoration(labelText: t('common.city')),
                items: [for (final c in _cities) DropdownMenuItem(value: c.id, child: Text(c.name))],
                onChanged: (value) => setState(() => _cityId = value),
              ),
            if (_scope == 'region' && _regions.isNotEmpty)
              DropdownButtonFormField<int>(
                initialValue: _regionId,
                isExpanded: true,
                decoration: InputDecoration(labelText: t('common.region')),
                items: [for (final r in _regions) DropdownMenuItem(value: r.id, child: Text(r.name))],
                onChanged: (value) => setState(() => _regionId = value),
              ),
            if (_scope == 'custom') Notice(text: t('offline.customHint')),
            const SizedBox(height: 12),
            ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: SizedBox(
                height: 220,
                child: WakacmMap(
                  center: _scope == 'custom' || center == null ? null : LatLon(center.lat, center.lon),
                  area: _scope == 'custom' ? null : bounds,
                  padding: const EdgeInsets.all(20),
                  onMoved: (view) {
                    if (_scope == 'custom') {
                      setState(() => _view = view);
                    } else {
                      _view = view;
                    }
                  },
                ),
              ),
            ),
            if (plan != null) ...[
              const SizedBox(height: 8),
              Text(
                '${t('offline.estimate', {'tiles': plan.tiles, 'size': _size(plan.tiles * _tileBytes)})} '
                '${t(plan.maxZoom >= _maxZoom ? 'offline.fullDetail' : 'offline.partialDetail')}',
                style: TextStyle(color: p.muted, fontSize: 13),
              ),
            ],
            const SizedBox(height: 12),
            if (_downloading) ...[
              LinearProgressIndicator(value: _progress, minHeight: 8, borderRadius: BorderRadius.circular(8)),
              const SizedBox(height: 6),
              Text(
                t('offline.saving', {'percent': ((_progress ?? 0) * 100).round()}),
                style: TextStyle(color: p.muted, fontSize: 13),
              ),
            ] else
              BusyButton(
                label: t('offline.start'),
                icon: Icons.download_rounded,
                onPressed: bounds == null || !Network.instance.online ? null : _download,
              ),
            const SizedBox(height: 20),
            SectionTitle(t('offline.zones')),
            if (_zones.isEmpty)
              Text(t('offline.noZone'), style: TextStyle(color: p.muted))
            else
              for (final zone in _zones)
                ListCard(
                  icon: Icons.map_rounded,
                  title: '${zone.metadata['name'] ?? ''}',
                  subtitle: [
                    if (zone.metadata['tiles'] is num) _size((zone.metadata['tiles'] as num) * _tileBytes),
                    if (zone.metadata['savedAt'] is String) I18n.instance.dateTime(zone.metadata['savedAt'] as String),
                  ].join(' · '),
                  trailing: IconButton(
                    tooltip: '${t('common.delete')} ${zone.metadata['name'] ?? ''}',
                    onPressed: () => _remove(zone),
                    icon: const Icon(Icons.delete_outline_rounded),
                  ),
                ),
            const SizedBox(height: 20),
            SectionTitle(t('offline.routes')),
            PageIntro(t('offline.routesText')),
            if (saved.isEmpty)
              Text(t('offline.noRoute'), style: TextStyle(color: p.muted))
            else
              for (final item in saved)
                ListCard(
                  icon: modeIcons[item.routes.first.mode]!,
                  title: '${_label(item.routes.first.origin.label)} → ${_label(item.routes.first.destination.label)}',
                  subtitle:
                      '${I18n.instance.distance(item.routes.first.distanceM)} · ${I18n.instance.dateTime(item.savedAt)}',
                  onTap: () => _open(item),
                  trailing: TextButton(onPressed: () => _open(item), child: Text(t('offline.open'))),
                ),
            const SizedBox(height: 16),
            Notice(text: t('offline.limits'), icon: Icons.help_outline_rounded),
          ],
        ),
      );
    },
  );
}
