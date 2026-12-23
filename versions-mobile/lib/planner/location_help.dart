import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import '../ui/theme.dart';

/// Ce que l'encart propose de faire, selon la cause de l'échec.
enum LocationFix { appSettings, locationSettings, ask, retry }

/// Cause affichée : `forever`, `service`, `dismissed`, `notFound` ou `outside` (mêmes idées que `location-help.ts`).
String helpCause(String? error, String? denial) {
  if (error == 'OUTSIDE_COVERAGE') return 'outside';
  if (denial == 'service') return 'service';
  if (error == 'GPS_DENIED') return denial == 'forever' ? 'forever' : 'dismissed';
  return 'notFound';
}

/// Étapes numérotées pour débloquer la position, par cause.
List<String> helpSteps(String cause) => switch (cause) {
  'forever' => [
    'mobile.locHelp.forever.1',
    'mobile.locHelp.forever.2',
    'mobile.locHelp.forever.3',
    'mobile.locHelp.back',
  ],
  'service' => ['mobile.locHelp.service.1', 'mobile.locHelp.back'],
  'dismissed' => ['mobile.locHelp.dismissed.1', 'mobile.locHelp.dismissed.2'],
  _ => const [],
};

LocationFix helpFix(String cause) => switch (cause) {
  'forever' => LocationFix.appSettings,
  'service' => LocationFix.locationSettings,
  'dismissed' => LocationFix.ask,
  _ => LocationFix.retry,
};

/// Encart posé sur la carte quand la position n'arrive pas : titre court, étapes précises (repliables, sans
/// animation), bouton qui mène directement au bon endroit et « Saisir mon départ ».
class LocationHelp extends StatefulWidget {
  const LocationHelp({
    super.key,
    required this.error,
    required this.denial,
    required this.message,
    required this.onFix,
    required this.onChooseOrigin,
  });

  final String error;
  final String? denial;

  /// Texte de l'erreur (position introuvable, hors du Cameroun) quand il n'y a pas d'étapes.
  final String message;
  final void Function(LocationFix fix) onFix;
  final VoidCallback onChooseOrigin;

  @override
  State<LocationHelp> createState() => _LocationHelpState();
}

class _LocationHelpState extends State<LocationHelp> {
  bool _open = true;

  @override
  Widget build(BuildContext context) {
    final palette = Palette.of(context);
    final cause = helpCause(widget.error, widget.denial);
    final steps = helpSteps(cause);
    final fix = helpFix(cause);
    final denied = cause == 'forever' || cause == 'dismissed';
    final (fixIcon, fixLabel) = switch (fix) {
      LocationFix.appSettings => (Icons.settings_rounded, t('mobile.gpsSettings')),
      LocationFix.locationSettings => (Icons.location_on_rounded, t('mobile.locHelp.turnOn')),
      LocationFix.ask => (Icons.my_location_rounded, t('mobile.locHelp.allow')),
      LocationFix.retry => (Icons.my_location_rounded, t('nav.retryGps')),
    };
    final tint = Color.alphaBlend(Palette.yellow.withValues(alpha: .10), palette.card);
    final edge = Color.alphaBlend(Palette.warning.withValues(alpha: .35), palette.border);
    return ConstrainedBox(
      // Posé sur la carte : il ne doit jamais la cacher entièrement.
      constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .5),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              decoration: BoxDecoration(
                color: tint,
                border: Border.all(color: edge),
                borderRadius: BorderRadius.circular(14),
              ),
              padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 34,
                        height: 34,
                        decoration: BoxDecoration(
                          color: Color.alphaBlend(Palette.yellow.withValues(alpha: .32), palette.card),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Icon(
                          denied
                              ? Icons.lock_rounded
                              : cause == 'service'
                              ? Icons.location_off_rounded
                              : Icons.warning_amber_rounded,
                          size: 19,
                          color: Palette.warning,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          t('mobile.locHelp.title.$cause'),
                          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5, height: 1.3),
                        ),
                      ),
                    ],
                  ),
                  if (steps.isEmpty && widget.message.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Text(widget.message, style: TextStyle(color: palette.muted, fontSize: 13.5, height: 1.4)),
                  ],
                  if (steps.isNotEmpty) ...[
                    InkWell(
                      onTap: () => setState(() => _open = !_open),
                      borderRadius: BorderRadius.circular(8),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(vertical: 8),
                        child: Row(
                          children: [
                            Text(
                              t('mobile.locHelp.how'),
                              style: TextStyle(color: palette.primary, fontWeight: FontWeight.w700, fontSize: 14),
                            ),
                            Icon(_open ? Icons.expand_less_rounded : Icons.expand_more_rounded, color: palette.primary),
                          ],
                        ),
                      ),
                    ),
                    if (_open)
                      for (final (i, step) in steps.indexed)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 6),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Container(
                                width: 22,
                                height: 22,
                                alignment: Alignment.center,
                                decoration: BoxDecoration(color: palette.primarySoft, shape: BoxShape.circle),
                                child: Text(
                                  '${i + 1}',
                                  style: TextStyle(color: palette.primary, fontSize: 12, fontWeight: FontWeight.w800),
                                ),
                              ),
                              const SizedBox(width: 9),
                              Expanded(child: Text(t(step), style: const TextStyle(fontSize: 13.5, height: 1.4))),
                            ],
                          ),
                        ),
                  ],
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      FilledButton.icon(
                        style: FilledButton.styleFrom(minimumSize: const Size(0, 42)),
                        onPressed: () => widget.onFix(fix),
                        icon: Icon(fixIcon, size: 19),
                        label: Text(fixLabel),
                      ),
                      OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(minimumSize: const Size(0, 42)),
                        onPressed: widget.onChooseOrigin,
                        icon: const Icon(Icons.edit_location_alt_rounded, size: 19),
                        label: Text(t('mobile.locHelp.type')),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
