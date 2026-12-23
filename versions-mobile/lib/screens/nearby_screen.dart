import 'dart:async';
import 'dart:math' as math;

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/categories.dart';
import '../core/geo.dart';
import '../core/i18n.dart';
import '../core/location.dart';
import '../core/models.dart';
import '../core/session.dart';
import '../planner/place_search_screen.dart';
import '../planner/planner_store.dart';
import '../planner/wakacm_map.dart';
import '../ui/icons.dart';
import '../ui/opening_hours.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

/// Résultats montrés d'un coup, puis par tranche avec « Voir plus ».
const _page = 8;

/// Déplacement de la carte au-delà duquel on cherche dans le nouveau secteur.
const _exploreM = 1200.0;
const _exploreDelay = Duration(milliseconds: 900);

/// Durée de vie des réponses gardées en mémoire.
const _cacheFor = Duration(minutes: 3);

/// Lieux utiles autour d'un point, comme `landmarks/nearby.page.ts` : autour du départ du planificateur, sinon de
/// la position actuelle.
class NearbyScreen extends StatefulWidget {
  const NearbyScreen({super.key, this.category});

  final String? category;

  @override
  State<NearbyScreen> createState() => _NearbyScreenState();
}

class _NearbyScreenState extends State<NearbyScreen> {
  final _selectedChip = GlobalKey();
  late String _category = nearbyCategories.contains(widget.category) ? widget.category! : 'PHARMACY';
  Place? _around = PlannerStore.instance.origin;
  List<Place>? _places;
  Place? _active;
  bool _loading = false;
  bool _locating = false;
  String _error = '';
  int _request = 0;
  final _map = GlobalKey<WakacmMapState>();

  /// Résultats affichés : les plus proches d'abord, la suite à la demande.
  int _shown = _page;

  /// Centre de la carte quand la personne l'a déplacée loin du point recherché.
  LatLon? _elsewhere;

  /// Recherche lancée depuis la carte : on garde le cadrage choisi par la personne.
  bool _fromMap = false;
  Timer? _exploreTimer;
  final _cache = <String, ({DateTime at, List<Place> places})>{};

  @override
  void dispose() {
    _exploreTimer?.cancel();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    // Catégorie demandée par un lien (menu, favoris, accueil) : sa pastille est amenée à l'écran.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final chip = _selectedChip.currentContext;
      if (chip != null) Scrollable.ensureVisible(chip, alignment: 0.5);
    });
    // Après la première image : la recherche met l'écran à jour (setState) dès son lancement.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (_around != null) {
        _search();
      } else {
        _locate();
      }
    });
  }

  Future<void> _locate() async {
    setState(() {
      _error = '';
      _locating = true;
    });
    try {
      final position = await currentPosition();
      if (mounted) _setCenter(Place.user(t('planner.myPosition'), position));
    } on LocationError catch (error) {
      if (mounted) setState(() => _error = I18n.instance.error(error.code));
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  Future<void> _chooseCenter() async {
    final result = await PlaceSearchScreen.open(
      context,
      label: t('nearby.around'),
      hint: t('planner.originPlaceholder'),
      near: _around ?? LocationService.instance.position,
      origin: true,
    );
    switch (result) {
      case PlaceChosen(:final place):
        _setCenter(place);
      case UseMyPosition():
        await _locate();
      case null:
        break;
    }
  }

  void _setCenter(Place place, {bool fromMap = false}) {
    _exploreTimer?.cancel();
    setState(() {
      _around = place;
      _fromMap = fromMap;
      _elsewhere = null;
    });
    _search();
  }

  /// Carte déplacée à la main : si l'on regarde un autre secteur, on propose (puis lance) la recherche à cet endroit.
  void _explored(Bounds bounds) {
    final point = LatLon((bounds.south + bounds.north) / 2, (bounds.west + bounds.east) / 2);
    final center = _around;
    _exploreTimer?.cancel();
    if (center != null && distance(center, point) < _exploreM) {
      if (_elsewhere != null) setState(() => _elsewhere = null);
      return;
    }
    setState(() => _elsewhere = point);
    // Chargement progressif : après une courte pause, la zone regardée est chargée d'elle-même.
    _exploreTimer = Timer(_exploreDelay, _searchHere);
  }

  void _searchHere() {
    final point = _elsewhere;
    if (point == null || !mounted) return;
    _setCenter(Place.user(t('nearby.mapArea'), point), fromMap: true);
  }

  void _choose(String category) {
    setState(() => _category = category);
    _search();
  }

  void _select(Place place) {
    setState(() => _active = place);
    _map.currentState?.show(place, zoom: 16);
  }

  void _go(Place place) {
    PlannerStore.instance.goTo(place);
    context.go('/planificateur');
  }

  Future<void> _search() async {
    final center = _around;
    if (center == null) return;
    final request = ++_request;
    // Même catégorie, même point (à 100 m près), il y a peu : la réponse précédente suffit, sans appel au serveur.
    final key = '$_category:${center.lat.toStringAsFixed(3)}:${center.lon.toStringAsFixed(3)}:${I18n.instance.lang}';
    final known = _cache[key];
    if (known != null && DateTime.now().difference(known.at) < _cacheFor) {
      setState(() {
        _places = known.places;
        _shown = _page;
        _active = null;
        _loading = false;
      });
      return;
    }
    setState(() {
      // Les résultats déjà affichés restent visibles pendant le chargement de la nouvelle zone.
      _loading = _places?.isNotEmpty != true;
      _active = null;
      _shown = _page;
    });
    try {
      final list = await Api.instance.get<List<dynamic>>('/places/nearby', {
        'category': _category,
        'lat': center.lat,
        'lon': center.lon,
        'lang': I18n.instance.lang,
      });
      final places = list.cast<Json>().map(Place.fromJson).toList()
        ..sort((a, b) => (a.distanceM ?? double.infinity).compareTo(b.distanceM ?? double.infinity));
      _cache[key] = (at: DateTime.now(), places: places);
      if (mounted && request == _request) setState(() => _places = places);
    } catch (error) {
      if (error is ApiError && error.code == 'CATEGORY_UNKNOWN') {
        if (mounted && request == _request) setState(() => _places = const []);
        return;
      }
      if (mounted && request == _request) setState(() => _places = null);
      Toasts.error(error);
    } finally {
      if (mounted && request == _request) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([I18n.instance, Features.instance]),
    builder: (context, _) {
      final p = Palette.of(context);
      final around = _around;
      final places = _places;
      return Scaffold(
        appBar: AppBar(title: Text(t('nav.nearby'))),
        body: Column(
          children: [
            SizedBox(
              height: MediaQuery.sizeOf(context).height * 0.34,
              child: Stack(
                children: [
                  Positioned.fill(
                    child: WakacmMap(
                      key: _map,
                      places: places ?? const [],
                      origin: around == null ? null : Endpoint(around.name, around),
                      center: around,
                      padding: const EdgeInsets.all(40),
                      autoFrame: !_fromMap,
                      onExplored: _explored,
                      onTap: (point) {
                        final match = places?.where((place) => place.name == point.name).firstOrNull;
                        if (match != null) _select(match);
                      },
                    ),
                  ),
                  if (_elsewhere != null)
                    Positioned(
                      top: 12,
                      left: 0,
                      right: 0,
                      child: Center(
                        child: FilledButton.icon(
                          onPressed: () {
                            _exploreTimer?.cancel();
                            _searchHere();
                          },
                          style: FilledButton.styleFrom(elevation: 4, visualDensity: VisualDensity.compact),
                          icon: const Icon(Icons.search_rounded, size: 18),
                          label: Text(t('nearby.searchArea')),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            Material(
              color: p.card,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 8, 4),
                child: Row(
                  children: [
                    Expanded(
                      child: InkWell(
                        borderRadius: BorderRadius.circular(14),
                        onTap: _chooseCenter,
                        child: Ink(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          decoration: BoxDecoration(
                            color: p.background,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: p.border),
                          ),
                          child: Row(
                            children: [
                              const Icon(Icons.trip_origin_rounded, size: 20, color: Palette.green),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(t('nearby.around'), style: TextStyle(color: p.muted, fontSize: 12)),
                                    Text(
                                      around?.name ?? t('planner.originPlaceholder'),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontWeight: FontWeight.w700,
                                        color: around == null ? p.muted : p.text,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    IconButton(
                      tooltip: t('planner.locate'),
                      onPressed: _locating ? null : _locate,
                      icon: _locating
                          ? const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2.4))
                          : Icon(Icons.my_location_rounded, color: p.primary),
                    ),
                  ],
                ),
              ),
            ),
            Material(
              color: p.card,
              child: SizedBox(
                height: 56,
                // Toutes les pastilles sont construites, pour pouvoir faire défiler jusqu'à celle qui est choisie.
                child: SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                  child: Row(
                    children: [
                      for (final category in nearbyCategories)
                        Padding(
                          key: _category == category ? _selectedChip : null,
                          padding: const EdgeInsets.only(right: 8),
                          child: ChoiceChip(
                            avatar: Icon(categoryIcon(category), size: 18),
                            label: Text(categoryLabel(category)),
                            selected: _category == category,
                            showCheckmark: false,
                            onSelected: (_) => _choose(category),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
            if (_error.isNotEmpty)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
                child: Notice(text: _error, kind: NoticeKind.warn),
              ),
            Expanded(
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : places == null
                  ? const SizedBox.shrink()
                  : places.isEmpty
                  ? EmptyState(icon: categoryIcon(_category), text: t('nearby.empty'))
                  : ListView(
                      padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                      children: [
                        for (final place in places.take(_shown))
                          ListCard(
                            icon: placeIcon(place),
                            title: place.name,
                            highlighted: identical(place, _active),
                            subtitle: [
                              I18n.instance.distance(place.distanceM ?? 0),
                              if (place.detail != null && place.detail!.isNotEmpty) place.detail!,
                            ].join(' · '),
                            below: place.openingTime == null
                                ? null
                                : OpenBadge(openingTime: place.openingTime, closingTime: place.closingTime, full: true),
                            onTap: () => _select(place),
                            trailing: Padding(
                              padding: const EdgeInsets.only(left: 6, right: 4),
                              child: FilledButton(
                                style: FilledButton.styleFrom(
                                  padding: const EdgeInsets.symmetric(horizontal: 14),
                                  visualDensity: VisualDensity.compact,
                                  minimumSize: const Size(0, 40),
                                ),
                                onPressed: () => _go(place),
                                child: Text(t('common.goThere')),
                              ),
                            ),
                          ),
                        if (places.length > _shown)
                          Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: OutlinedButton(
                              onPressed: () => setState(() => _shown += _page),
                              child: Text(t('nearby.more', {'count': math.min(_page, places.length - _shown)})),
                            ),
                          ),
                      ],
                    ),
            ),
          ],
        ),
      );
    },
  );
}
