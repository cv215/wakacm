import 'dart:async';

import 'package:geolocator/geolocator.dart';
import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import '../core/location.dart';
import '../core/models.dart';
import '../planner/wakacm_map.dart';
import '../ui/theme.dart';

/// Même limite que le serveur : au-delà, le point peut tomber chez le voisin.
const _acceptedM = 30.0;

/// Assez précis pour ne pas attendre mieux.
const _excellentM = 8.0;

/// Les premières mesures d'un GPS sont les moins bonnes : on lui laisse le temps de s'affiner.
const _settle = Duration(seconds: 8);
const _slow = Duration(seconds: 25);
const _retry = Duration(seconds: 2);

/// Position prise par le GPS pendant que la personne se trouve au lieu qu'elle ajoute, comme
/// `landmarks/on-site-position.ts`. Rien ne se choisit à distance.
class OnSitePosition extends StatefulWidget {
  const OnSitePosition({
    super.key,
    required this.position,
    required this.onChanged,
    this.titleKey = 'onSite.title',
    this.textKey = 'onSite.text',
  });

  final LivePosition? position;
  final ValueChanged<LivePosition?> onChanged;

  /// Textes de l'encadré : ajout d'un lieu par défaut, preuve de position ailleurs.
  final String titleKey;
  final String textKey;

  @override
  State<OnSitePosition> createState() => _OnSitePositionState();
}

class _OnSitePositionState extends State<OnSitePosition> {
  LivePosition? _best;
  bool _measuring = false;
  bool _slowGps = false;
  String? _error;
  StreamSubscription<Position>? _watch;
  final List<Timer> _timers = [];
  bool _settled = false;

  @override
  void dispose() {
    _halt();
    super.dispose();
  }

  void _measure() {
    _halt();
    widget.onChanged(null);
    setState(() {
      _best = null;
      _error = null;
      _slowGps = false;
      _settled = false;
      _measuring = true;
    });
    _timers.addAll([
      Timer(_settle, () {
        _settled = true;
        _accept();
      }),
      Timer(_slow, () {
        if (mounted) setState(() => _slowGps = true);
      }),
    ]);
    _listen();
  }

  Future<void> _listen() async {
    await _watch?.cancel();
    _watch = null;
    try {
      await ensureLocation();
    } on LocationError catch (error) {
      _fail(error.code);
      return;
    }
    if (!_measuring) return;
    // Jamais une ancienne position : elle pourrait dater d'un autre endroit.
    _watch =
        Geolocator.getPositionStream(
          locationSettings: const LocationSettings(accuracy: LocationAccuracy.best, distanceFilter: 0),
        ).listen(
          (p) {
            final best = _best;
            setState(() {
              _error = null;
              if (best == null || p.accuracy <= best.accuracy) {
                _best = LivePosition(p.latitude, p.longitude, p.accuracy, null, null, p.isMocked);
              }
            });
            _accept();
          },
          onError: (Object error) {
            if (error is TimeoutException) return;
            _fail(error is PermissionDeniedException ? 'GPS_DENIED' : 'GPS_UNAVAILABLE');
          },
        );
  }

  void _fail(String code) {
    if (!mounted) return;
    setState(() => _error = code);
    // GPS coupé un instant ou pas encore activé : la mesure reprend seule.
    if (code != 'GPS_DENIED') {
      _timers.add(Timer(_retry, _listen));
    } else {
      _halt();
    }
  }

  void _accept() {
    final best = _best;
    if (best == null || best.accuracy > (_settled ? _acceptedM : _excellentM)) return;
    _halt();
    widget.onChanged(best);
  }

  void _halt() {
    for (final timer in _timers) {
      timer.cancel();
    }
    _timers.clear();
    _watch?.cancel();
    _watch = null;
    if (mounted && _measuring) setState(() => _measuring = false);
    _measuring = false;
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    final position = widget.position;
    final marker = position ?? _best;
    final error = _error;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: p.primarySoft, borderRadius: BorderRadius.circular(14)),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(Icons.location_on_rounded, color: Palette.red, size: 26),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(t(widget.titleKey), style: const TextStyle(fontWeight: FontWeight.w800)),
                    const SizedBox(height: 2),
                    Text(t(widget.textKey), style: TextStyle(color: p.text, fontSize: 13.5, height: 1.35)),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        if (position != null)
          Row(
            children: [
              Icon(Icons.check_circle_rounded, color: p.primary, size: 20),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  t('onSite.done', {'metres': position.accuracy.ceil()}),
                  style: TextStyle(color: p.primary, fontWeight: FontWeight.w700),
                ),
              ),
            ],
          )
        else if (_measuring) ...[
          Text(
            _best != null ? t('onSite.measuring', {'metres': _best!.accuracy.ceil()}) : t('onSite.searching'),
            style: const TextStyle(fontSize: 13.5),
          ),
          if (_slowGps)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(t('onSite.slow'), style: const TextStyle(color: Palette.danger, fontSize: 13)),
            ),
        ],
        if (error != null)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
              t(error == 'GPS_DENIED' ? 'onSite.denied' : 'onSite.unavailable'),
              style: const TextStyle(color: Palette.danger, fontSize: 13),
            ),
          ),
        if (marker != null) ...[
          const SizedBox(height: 10),
          ClipRRect(
            borderRadius: BorderRadius.circular(14),
            child: SizedBox(
              height: 200,
              child: WakacmMap(
                destination: Endpoint(t('picker.selected'), marker),
                center: marker,
                padding: const EdgeInsets.all(30),
              ),
            ),
          ),
        ],
        if (position != null) ...[
          const SizedBox(height: 6),
          Text(t('onSite.check'), style: TextStyle(color: p.muted, fontSize: 12.5)),
        ],
        const SizedBox(height: 10),
        if (position != null)
          OutlinedButton.icon(
            onPressed: _measuring ? null : _measure,
            icon: const Icon(Icons.my_location_rounded),
            label: Text(t('onSite.again')),
          )
        else
          FilledButton.icon(
            onPressed: _measuring ? null : _measure,
            icon: _measuring
                ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2.2))
                : const Icon(Icons.my_location_rounded),
            label: Text(t(_measuring ? 'onSite.wait' : 'onSite.start')),
          ),
      ],
    );
  }
}
