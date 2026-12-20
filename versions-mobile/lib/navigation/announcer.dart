import '../core/i18n.dart';
import '../core/models.dart';
import 'route_tracker.dart';

// Choisit quoi dire et quand, sans jamais répéter une annonce (`navigation/announcer.ts`).

/// Distances d'annonce avant une manœuvre : lointaine, proche, immédiate (m).
const _thresholds = {
  TransportMode.WALK: (0.0, 60.0, 15.0),
  TransportMode.BICYCLE: (200.0, 80.0, 25.0),
  TransportMode.MOTORCYCLE: (300.0, 120.0, 35.0),
  TransportMode.CAR: (400.0, 150.0, 45.0),
};
const _landmarkM = 60.0;

/// Longueur de route à partir de laquelle on rassure le conducteur sur la suite (m).
const _longStretchM = 1500.0;

/// Mesure en toutes lettres : les voix lisent mal « 12 min » ou « 2.5 km ».
String _measure(String lang, num value, String unit) {
  final plural = value > 1;
  final number = value is double && value != value.roundToDouble()
      ? (lang == 'fr' ? value.toString().replaceAll('.', ',') : value.toString())
      : value.round().toString();
  final names = lang == 'fr'
      ? {'kilometer': 'kilomètre', 'hour': 'heure', 'minute': 'minute'}
      : {'kilometer': 'kilometer', 'hour': 'hour', 'minute': 'minute'};
  return '$number ${names[unit]}${plural ? 's' : ''}';
}

String spokenDuration(String lang, num seconds) {
  final total = (seconds / 60).round().clamp(1, 1 << 30);
  final hours = total ~/ 60, minutes = total % 60;
  return [if (hours > 0) _measure(lang, hours, 'hour'), if (minutes > 0) _measure(lang, minutes, 'minute')].join(' ');
}

class Announcer {
  Announcer(this.route);

  RouteInfo route;
  final Set<String> _said = {};

  /// Les phrases de liaison suivent la langue des instructions, jamais l'inverse.
  String get _lang => route.language ?? I18n.instance.lang;

  List<String> next(Progress progress) {
    final phrases = <String>[];
    final step = progress.stepIndex < route.steps.length ? route.steps[progress.stepIndex] : null;
    final (far, near, now) = _thresholds[route.mode]!;
    String key(String level) => '${progress.stepIndex}:$level';
    if (step != null && step.kind != 'ARRIVE') {
      if (progress.toStepM <= now) {
        if (_once(key('now'))) phrases.add(step.voice);
        _said.addAll([key('near'), key('far')]);
      } else if (step.kind == 'EXIT_ROUNDABOUT') {
        // La sortie vient d'être annoncée à l'entrée du rond-point : on ne la rappelle qu'au bon moment.
      } else if (progress.toStepM <= near) {
        if (_once(key('near'))) phrases.add(_ahead(progress.toStepM, step.voiceAlert ?? step.voice));
        _said.add(key('far'));
      } else if (progress.toStepM <= far && _once(key('far'))) {
        phrases.add(_ahead(progress.toStepM, step.voiceAlert ?? step.voice));
      }
    }
    if (phrases.isEmpty && progress.toStepM >= _longStretchM && _once(key('continue'))) {
      final km = progress.toStepM / 1000;
      final rounded = km < 10 ? (km * 2).round() / 2 : km.roundToDouble();
      phrases.add(I18n.instance.t('voice.continue', {'distance': _measure(_lang, rounded, 'kilometer')}, _lang));
    }
    // Les repères passent après la manœuvre, et jamais juste avant un changement de direction.
    if (phrases.isEmpty && progress.toStepM > near) {
      for (final (index, landmark) in route.landmarks.indexed) {
        if ((landmark.alongM - progress.alongM).abs() <= _landmarkM && _once('landmark:$index')) {
          final key = landmark.category == 'NEIGHBORHOOD' ? 'voice.neighborhood' : 'voice.landmark';
          phrases.add(I18n.instance.t(key, {'name': landmark.name}, _lang));
        }
      }
    }
    return phrases;
  }

  String _ahead(double meters, String text) {
    final rounded = meters >= 100 ? (meters / 50).round() * 50 : ((meters / 10).round() * 10).clamp(10, 100);
    final action = text.isEmpty ? text : text[0].toLowerCase() + text.substring(1);
    return I18n.instance.t('voice.ahead', {'meters': rounded, 'action': action}, _lang);
  }

  bool _once(String key) => _said.add(key);
}
