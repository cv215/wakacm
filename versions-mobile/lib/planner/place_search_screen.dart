import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/categories.dart';
import '../core/geo.dart';
import '../core/i18n.dart';
import '../core/location.dart';
import '../core/models.dart';
import '../core/session.dart';
import '../core/storage.dart';
import '../ui/icons.dart';
import '../ui/opening_hours.dart';
import '../ui/theme.dart';

// Recherche d'un lieu en plein écran (maquette « Recherche destination »), mêmes règles que `map/place-search.ts` :
// suggestions après 2 lettres et 280 ms, lieux récents tant que rien n'est tapé, Entrée retient le premier résultat.
// Taper un type de lieu (« pharmacie », « resto », « boutique »…) propose en tête les plus proches de la personne.

const _recentLimit = 6;

String get _recentKey => Account.key('recentPlaces');

List<Place> recentPlaces() {
  try {
    return (Storage.instance.get<List<dynamic>>(_recentKey) ?? const []).cast<Json>().map(Place.fromJson).toList();
  } catch (_) {
    return const [];
  }
}

void rememberPlace(Place place) {
  final others = recentPlaces().where((p) => p.name != place.name || p.detail != place.detail);
  Storage.instance.set(_recentKey, [place.toJson(), ...others.map((p) => p.toJson())].take(_recentLimit).toList());
}

/// Résultat de l'écran : un lieu, ou la demande de repartir de la position de l'appareil.
sealed class SearchResult {}

class PlaceChosen extends SearchResult {
  PlaceChosen(this.place);
  final Place place;
}

class UseMyPosition extends SearchResult {}

/// Cherche les lieux qui correspondent au texte ; la liste peut être vide.
Future<List<Place>> searchPlaces(String text, LatLon? near) async {
  final json = await Api.instance.get<Json>('/places/search', {
    'q': text,
    'lat': near?.lat,
    'lon': near?.lon,
    'lang': I18n.instance.lang,
  });
  return ((json['places'] as List?) ?? const []).cast<Json>().map(Place.fromJson).toList();
}

class PlaceSearchScreen extends StatefulWidget {
  const PlaceSearchScreen({
    super.key,
    required this.label,
    this.hint = '',
    this.near,
    this.initial = '',
    this.origin = false,
  });

  final String label;
  final String hint;
  final LatLon? near;
  final String initial;

  /// Champ de départ : propose aussi « Ma position ».
  final bool origin;

  static Future<SearchResult?> open(
    BuildContext context, {
    required String label,
    String hint = '',
    LatLon? near,
    String initial = '',
    bool origin = false,
  }) => Navigator.of(context).push<SearchResult>(
    MaterialPageRoute(
      builder: (_) => PlaceSearchScreen(label: label, hint: hint, near: near, initial: initial, origin: origin),
    ),
  );

  @override
  State<PlaceSearchScreen> createState() => _PlaceSearchScreenState();
}

class _PlaceSearchScreenState extends State<PlaceSearchScreen> {
  late final TextEditingController _text = TextEditingController(text: widget.initial);
  Timer? _timer;
  int _request = 0;
  List<Place> _results = const [];
  List<Place> _recent = recentPlaces();
  bool _searched = false;
  bool _loading = false;
  String _message = '';

  /// Type de lieu demandé par le texte, et les lieux de ce type autour de la personne.
  String? _category;
  List<Place>? _nearby;
  bool _nearbyLoading = false;
  String? _nearbyError;
  int _nearbyRequest = 0;

  bool get _nearbyOn => Features.instance.enabled('NEARBY');

  @override
  void initState() {
    super.initState();
    // Taper remplace directement l'ancien lieu, sans l'effacer lettre par lettre.
    _text.selection = TextSelection(baseOffset: 0, extentOffset: _text.text.length);
  }

  @override
  void dispose() {
    _timer?.cancel();
    _text.dispose();
    super.dispose();
  }

  void _type(String text) {
    _timer?.cancel();
    _request++;
    _askNearby(_nearbyOn ? categoryOf(text) : null);
    if (text.trim().length < 2) {
      setState(() {
        _searched = false;
        _loading = false;
      });
      return;
    }
    setState(() => _loading = true);
    _timer = Timer(const Duration(milliseconds: 280), () => _search(text.trim()));
  }

  Future<void> _search(String text) async {
    final request = _request;
    var places = <Place>[];
    var message = t('search.empty');
    try {
      // Les lieux proches de la personne passent devant : sans point de départ choisi, sa propre position compte.
      places = await searchPlaces(text, widget.near ?? LocationService.instance.position);
    } catch (error) {
      message = I18n.instance.error(ApiError.from(error).code);
    }
    if (!mounted || request != _request) return;
    setState(() {
      _results = places;
      _message = message;
      _searched = true;
      _loading = false;
    });
  }

  void _askNearby(String? category) {
    if (category == _category) return;
    final request = ++_nearbyRequest;
    setState(() {
      _category = category;
      _nearby = null;
      _nearbyError = null;
      _nearbyLoading = category != null;
    });
    if (category != null) _loadNearby(category, request);
  }

  Future<void> _loadNearby(String category, int request) async {
    List<Place>? places;
    String? error;
    try {
      // Autour de la personne d'abord ; à défaut, autour du point de départ choisi.
      LatLon? center = LocationService.instance.position ?? widget.near;
      center ??= await currentPosition(precise: false).timeout(const Duration(seconds: 12));
      final list = await Api.instance.get<List<dynamic>>('/places/nearby', {
        'category': category,
        'lat': center.lat,
        'lon': center.lon,
        'lang': I18n.instance.lang,
      });
      places = list.cast<Json>().map(Place.fromJson).take(10).toList();
    } on ApiError catch (e) {
      // Serveur pas encore à jour pour ce type de lieu : rien à proposer, ce n'est pas une panne.
      if (e.code == 'CATEGORY_UNKNOWN') {
        places = const [];
      } else {
        error = I18n.instance.error(e.code);
      }
    } catch (_) {
      error = t('mobile.needPosition');
    }
    if (!mounted || request != _nearbyRequest) return;
    setState(() {
      _nearby = places;
      _nearbyError = error;
      _nearbyLoading = false;
    });
  }

  void _chooseCategory(String category) {
    final label = categoryLabel(category);
    _text.value = TextEditingValue(
      text: label,
      selection: TextSelection.collapsed(offset: label.length),
    );
    _type(label);
  }

  /// Entrée sans choisir : on retient la première suggestion, comme `resolve()` du site.
  Future<void> _submit(String text) async {
    if (text.trim().length < 2) return;
    final nearby = _nearby;
    if (_category != null && nearby != null && nearby.isNotEmpty) {
      _pick(nearby.first);
      return;
    }
    _timer?.cancel();
    final request = ++_request;
    if (!_searched || _loading) await _search(text.trim());
    if (!mounted || request != _request || _results.isEmpty) return;
    _pick(_results.first);
  }

  void _pick(Place place) {
    rememberPlace(place);
    Navigator.of(context).pop(PlaceChosen(place));
  }

  /// Un seul mot tapé : nombre d'adresses complètes proposées qui le contiennent, annoncé au-dessus de la liste.
  int _addressCount(List<Place> shown) {
    final words = _text.text.trim().split(RegExp(r'\s+')).where((w) => w.isNotEmpty).toList();
    if (!_searched || _category != null || words.length != 1) return 0;
    bool has(String? text) => text != null && highlight(text, words.first).any((p) => p.hit);
    return shown.where((p) => has(p.name) || has(p.detail)).length;
  }

  void _clearRecent() {
    Storage.instance.remove(_recentKey);
    setState(() => _recent = const []);
  }

  @override
  Widget build(BuildContext context) {
    final palette = Palette.of(context);
    final nearby = _nearby ?? const <Place>[];
    // Un lieu déjà proposé à proximité n'est pas répété dans les résultats.
    final shown = (_searched ? _results : _recent)
        .where(
          (r) => !nearby.any((n) => n.name == r.name && (n.lat - r.lat).abs() < 0.002 && (n.lon - r.lon).abs() < 0.002),
        )
        .toList();
    final category = _category;
    // Recherche d'un type de lieu : le plus proche d'abord (tri stable, les lieux sans distance restent à la fin).
    if (_searched && category != null) {
      final order = Map<Place, int>.identity();
      for (var i = 0; i < shown.length; i++) {
        order[shown[i]] = i;
      }
      shown.sort((a, b) {
        final da = a.distanceM, db = b.distanceM;
        if (da == null || db == null) return da == db ? order[a]! - order[b]! : (da == null ? 1 : -1);
        final byDistance = da.compareTo(db);
        return byDistance != 0 ? byDistance : order[a]! - order[b]!;
      });
    }
    return Scaffold(
      appBar: AppBar(
        titleSpacing: 0,
        title: TextField(
          controller: _text,
          autofocus: true,
          textInputAction: TextInputAction.search,
          onChanged: _type,
          onSubmitted: _submit,
          decoration: InputDecoration(
            hintText: widget.hint.isEmpty ? widget.label : widget.hint,
            border: InputBorder.none,
            enabledBorder: InputBorder.none,
            focusedBorder: InputBorder.none,
            filled: false,
            contentPadding: EdgeInsets.zero,
          ),
        ),
        actions: [
          if (_text.text.isNotEmpty)
            IconButton(
              tooltip: t('common.cancel'),
              icon: const Icon(Icons.close_rounded),
              onPressed: () {
                _text.clear();
                _type('');
              },
            ),
        ],
        bottom: _loading
            ? const PreferredSize(preferredSize: Size.fromHeight(2), child: LinearProgressIndicator(minHeight: 2))
            : null,
      ),
      body: ListView(
        padding: const EdgeInsets.only(bottom: 24),
        children: [
          if (widget.origin && !_searched)
            ListTile(
              leading: const CircleAvatar(
                backgroundColor: Color(0x221F5FA8),
                child: Icon(Icons.my_location_rounded, color: Palette.info),
              ),
              title: Text(t('planner.locate'), style: const TextStyle(fontWeight: FontWeight.w600)),
              onTap: () => Navigator.of(context).pop(UseMyPosition()),
            ),
          if (_nearbyOn && !_searched && category == null && _text.text.trim().isEmpty)
            _CategoryChips(onPick: _chooseCategory),
          if (!_searched && _recent.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 4, 0),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      t('search.recent'),
                      style: TextStyle(color: palette.muted, fontWeight: FontWeight.w600),
                    ),
                  ),
                  TextButton(onPressed: _clearRecent, child: Text(t('search.clearRecent'))),
                ],
              ),
            ),
          if (category != null) ...[
            _SectionLabel(
              icon: categoryIcon(category),
              text: t('mobile.nearYou', {'category': categoryLabel(category)}),
              busy: _nearbyLoading,
            ),
            if (_nearbyError != null)
              _Muted(_nearbyError!)
            else if (_nearby != null && nearby.isEmpty)
              _Muted(t('mobile.nearNone'))
            else
              for (final place in nearby) _PlaceTile(place: place, recent: false, onTap: () => _pick(place)),
            if (_searched && shown.isNotEmpty) _SectionLabel(text: t('mobile.otherResults')),
          ],
          if (_addressCount(shown) > 1)
            _SectionLabel(
              icon: Icons.place_rounded,
              text: t('search.addressesWith', {'count': '${_addressCount(shown)}', 'word': _text.text.trim()}),
            ),
          for (final place in shown)
            _PlaceTile(place: place, recent: !_searched, query: _searched ? _text.text : '', onTap: () => _pick(place)),
          if (_searched && _results.isEmpty && category == null)
            Padding(
              padding: const EdgeInsets.all(24),
              child: Text(
                _message,
                textAlign: TextAlign.center,
                style: TextStyle(color: palette.muted),
              ),
            ),
        ],
      ),
    );
  }
}

class _CategoryChips extends StatelessWidget {
  const _CategoryChips({required this.onPick});

  final ValueChanged<String> onPick;

  @override
  Widget build(BuildContext context) {
    final palette = Palette.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _SectionLabel(icon: Icons.near_me_rounded, text: t('mobile.aroundMe')),
        SizedBox(
          height: 44,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            children: [
              for (final category in nearbyCategories)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  child: ActionChip(
                    avatar: Icon(categoryIcon(category), size: 18, color: palette.primary),
                    label: Text(categoryLabel(category)),
                    onPressed: () => onPick(category),
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 4),
      ],
    );
  }
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel({required this.text, this.icon, this.busy = false});

  final String text;
  final IconData? icon;
  final bool busy;

  @override
  Widget build(BuildContext context) {
    final palette = Palette.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 6),
      child: Row(
        children: [
          if (icon != null) ...[Icon(icon, size: 18, color: palette.primary), const SizedBox(width: 8)],
          Expanded(
            child: Text(
              text,
              style: TextStyle(color: palette.muted, fontWeight: FontWeight.w700),
            ),
          ),
          if (busy) const SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2)),
        ],
      ),
    );
  }
}

class _Muted extends StatelessWidget {
  const _Muted(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
    child: Text(text, style: TextStyle(color: Palette.of(context).muted)),
  );
}

class _PlaceTile extends StatelessWidget {
  const _PlaceTile({required this.place, required this.recent, required this.onTap, this.query = ''});

  final Place place;
  final bool recent;

  /// Texte tapé, dont les mots sont mis en évidence dans le nom et l'adresse complète.
  final String query;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final palette = Palette.of(context);
    final category = I18n.instance.code('category', place.type);
    final full = query.isNotEmpty;
    final mark = TextStyle(fontWeight: FontWeight.w800, decoration: TextDecoration.underline, color: palette.primary);
    List<TextSpan> spans(String text, TextStyle hit) => [
      for (final part in highlight(text, query)) TextSpan(text: part.text, style: part.hit ? hit : null),
    ];
    final detailSpans = [
      TextSpan(text: category),
      if (place.detail?.isNotEmpty ?? false) ...[
        TextSpan(text: category.isEmpty ? '' : ' · '),
        ...spans(place.detail!, mark.copyWith(color: palette.text)),
      ],
    ];
    // Recherche en cours : l'adresse complète s'affiche en entier, sur deux lignes au besoin.
    final detail = Text.rich(
      TextSpan(children: detailSpans),
      maxLines: full ? 3 : 1,
      overflow: TextOverflow.ellipsis,
    );
    return ListTile(
      onTap: onTap,
      leading: CircleAvatar(
        backgroundColor: palette.primarySoft,
        child: Icon(recent ? Icons.history_rounded : placeIcon(place), color: palette.primary, size: 22),
      ),
      title: Text.rich(
        TextSpan(children: spans(fullName(place), mark)),
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: const TextStyle(fontWeight: FontWeight.w600),
      ),
      subtitle: place.openingTime == null
          ? detail
          : Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                detail,
                const SizedBox(height: 4),
                OpenBadge(openingTime: place.openingTime, closingTime: place.closingTime),
              ],
            ),
      trailing: place.distanceM == null
          ? null
          : Text(I18n.instance.distance(place.distanceM!), style: TextStyle(color: palette.muted, fontSize: 13)),
    );
  }
}
