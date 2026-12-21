import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/categories.dart';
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

  void _setCenter(Place place) {
    setState(() => _around = place);
    _search();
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
    setState(() {
      _loading = true;
      _active = null;
    });
    try {
      final list = await Api.instance.get<List<dynamic>>('/places/nearby', {
        'category': _category,
        'lat': center.lat,
        'lon': center.lon,
        'lang': I18n.instance.lang,
      });
      if (mounted && request == _request) setState(() => _places = list.cast<Json>().map(Place.fromJson).toList());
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
              child: WakacmMap(
                key: _map,
                places: places ?? const [],
                origin: around == null ? null : Endpoint(around.name, around),
                center: around,
                padding: const EdgeInsets.all(40),
                onTap: (point) {
                  final match = places?.where((place) => place.name == point.name).firstOrNull;
                  if (match != null) _select(match);
                },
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
                        for (final place in places)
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
                      ],
                    ),
            ),
          ],
        ),
      );
    },
  );
}
