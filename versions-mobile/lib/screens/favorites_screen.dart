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
import '../ui/icons.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

/// Favoris, comme `favorites/favorites.page.ts`, suivis des « lieux utiles » de la maquette (raccourcis vers
/// « À proximité »).
class FavoritesScreen extends StatefulWidget {
  const FavoritesScreen({super.key});

  @override
  State<FavoritesScreen> createState() => _FavoritesScreenState();
}

class _FavoritesScreenState extends State<FavoritesScreen> {
  List<Favorite>? _items;
  bool _failed = false;
  bool _adding = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final list = await Api.instance.get<List<dynamic>>('/favorites');
      if (!mounted) return;
      setState(() {
        _items = list.cast<Json>().map(Favorite.fromJson).toList();
        _failed = false;
      });
    } catch (error) {
      if (mounted) setState(() => _failed = _items == null);
      Toasts.error(error);
    }
  }

  Future<void> _add() async {
    final result = await PlaceSearchScreen.open(
      context,
      label: t('favorites.search'),
      hint: t('planner.destinationPlaceholder'),
      near: LocationService.instance.position,
    );
    if (result is! PlaceChosen) return;
    final place = result.place;
    final detail = place.detail;
    setState(() => _adding = true);
    try {
      await Api.instance.post<void>('/favorites', {
        'label': fullName(place),
        'detail': detail == null || detail.length <= 255 ? detail : detail.substring(0, 255),
        'lat': place.lat,
        'lon': place.lon,
      });
      Toasts.success(t('favorites.added'));
      await _load();
    } catch (error) {
      Toasts.error(error);
    } finally {
      if (mounted) setState(() => _adding = false);
    }
  }

  Future<void> _remove(Favorite item) async {
    try {
      await Api.instance.delete('/favorites/${item.id}');
      setState(() => _items = _items!.where((other) => other.id != item.id).toList());
    } catch (error) {
      Toasts.error(error);
    }
  }

  void _go(Favorite item) {
    PlannerStore.instance.goTo(
      Place.fromJson({
        'source': 'USER',
        'type': 'OTHER',
        'name': item.label,
        'detail': item.detail,
        'lat': item.lat,
        'lon': item.lon,
      }),
    );
    context.go('/planificateur');
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([I18n.instance, Features.instance]),
    builder: (context, _) {
      final items = _items;
      final nearby = Features.instance.enabled('NEARBY');
      return Scaffold(
        appBar: AppBar(title: Text(t('nav.favorites'))),
        floatingActionButton: FloatingActionButton.extended(
          onPressed: _adding ? null : _add,
          icon: _adding
              ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2.4))
              : const Icon(Icons.add_location_alt_rounded),
          label: Text(t('favorites.search')),
        ),
        body: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
            children: [
              PageIntro(t('favorites.text')),
              if (items == null)
                _failed
                    ? EmptyState(
                        icon: Icons.cloud_off_rounded,
                        text: t('error.OFFLINE'),
                        action: OutlinedButton(onPressed: _load, child: Text(t('mobile.retry'))),
                      )
                    : const Padding(
                        padding: EdgeInsets.all(32),
                        child: Center(child: CircularProgressIndicator()),
                      )
              else if (items.isEmpty)
                EmptyState(
                  icon: Icons.favorite_border_rounded,
                  text: '${t('favorites.emptyTitle')}\n${t('favorites.empty')}',
                )
              else
                for (final item in items)
                  ListCard(
                    icon: Icons.favorite_rounded,
                    title: item.label,
                    subtitle: item.detail,
                    onTap: () => _go(item),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        FilledButton.tonal(
                          style: FilledButton.styleFrom(
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            visualDensity: VisualDensity.compact,
                            minimumSize: const Size(0, 40),
                          ),
                          onPressed: () => _go(item),
                          child: Text(t('common.goThere')),
                        ),
                        IconButton(
                          tooltip: '${t('common.delete')} ${item.label}',
                          onPressed: () => _remove(item),
                          icon: const Icon(Icons.delete_outline_rounded),
                        ),
                      ],
                    ),
                  ),
              if (nearby) ...[
                const SizedBox(height: 10),
                SectionTitle(t('mobile.usefulPlaces')),
                _UsefulPlaces(onPick: (category) => context.go('/a-proximite?categorie=$category')),
              ],
            ],
          ),
        ),
      );
    },
  );
}

/// Grille de catégories : pharmacie, hôpital, station-service…
class _UsefulPlaces extends StatelessWidget {
  const _UsefulPlaces({required this.onPick});

  final ValueChanged<String> onPick;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return GridView.count(
      crossAxisCount: 3,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      mainAxisSpacing: 10,
      crossAxisSpacing: 10,
      childAspectRatio: 1.05,
      children: [
        for (final category in nearbyCategories)
          Material(
            color: p.card,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
              side: BorderSide(color: p.border),
            ),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: () => onPick(category),
              child: Padding(
                padding: const EdgeInsets.all(8),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    IconTile(categoryIcon(category), size: 42),
                    const SizedBox(height: 8),
                    Text(
                      categoryLabel(category),
                      textAlign: TextAlign.center,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }
}
