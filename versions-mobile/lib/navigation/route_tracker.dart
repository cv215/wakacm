import 'dart:math' as math;

import '../core/geo.dart';
import '../core/models.dart';

// Situe les positions GPS réelles sur l'itinéraire, comme `navigation/route-tracker.ts`.
// Aucune position n'est inventée ni extrapolée.

class Fix extends LatLon {
  const Fix(super.lat, super.lon, {required this.accuracy, this.heading, this.speed});
  final double accuracy;
  final double? heading;
  final double? speed;
}

class Progress {
  const Progress({
    required this.position,
    required this.heading,
    required this.alongM,
    required this.offsetM,
    required this.remainingM,
    required this.remainingS,
    required this.stepIndex,
    required this.toStepM,
    required this.offRoute,
    required this.arrived,
  });
  final LatLon position;
  final double heading;
  final double alongM;
  final double offsetM;
  final double remainingM;
  final int remainingS;

  /// Prochaine manœuvre (index dans route.steps).
  final int stepIndex;
  final double toStepM;
  final bool offRoute;
  final bool arrived;
}

const _offRouteM = {
  TransportMode.WALK: 35.0,
  TransportMode.BICYCLE: 40.0,
  TransportMode.MOTORCYCLE: 45.0,
  TransportMode.CAR: 50.0,
};
const _offRouteFixes = 3;
const _arrivalM = {
  TransportMode.WALK: 20.0,
  TransportMode.BICYCLE: 25.0,
  TransportMode.MOTORCYCLE: 30.0,
  TransportMode.CAR: 35.0,
};
const _maxUsableAccuracyM = 100.0;

class _Projection {
  const _Projection(this.offset, this.along, this.point, this.bearing);
  final double offset;
  final double along;
  final LatLon point;
  final double bearing;
}

class RouteTracker {
  RouteTracker(this.route) : coords = decodeShape(route.shape) {
    for (var i = 1; i < coords.length; i++) {
      _cumulative.add(_cumulative[i - 1] + distance(coords[i - 1], coords[i]));
    }
    totalM = _cumulative.last;
    _stepAt = [for (final step in route.steps) _cumulative[math.min(step.shapeIndex, _cumulative.length - 1)]];
  }

  final RouteInfo route;
  final List<LatLon> coords;
  late final double totalM;
  final List<double> _cumulative = [0];
  late final List<double> _stepAt;
  double _along = 0;
  int _offCount = 0;

  /// Null quand la position est trop imprécise pour guider sans risque d'erreur.
  Progress? update(Fix fix) {
    if (fix.accuracy > _maxUsableAccuracyM || coords.length < 2) return null;
    final mode = route.mode;
    // On cherche d'abord près de la progression connue : utile quand la route repasse au même endroit.
    var best = _project(fix, _along - 80, _along + 1500);
    if (best.offset > _offRouteM[mode]!) {
      final anywhere = _project(fix, 0, totalM);
      if (anywhere.offset < best.offset) best = anywhere;
    }
    final limit = _offRouteM[mode]! + math.min(fix.accuracy, 40);
    final away = best.offset > limit;
    _offCount = away ? _offCount + 1 : 0;
    if (!away) _along = best.along;

    final onRouteM = math.max(0.0, totalM - _along);
    final stepIndex = _nextStep(_along);
    final direct = distance(fix, coords.last);
    final arrival = _arrivalM[mode]!;
    // Hors du tracé, il faut d'abord le rejoindre : la distance et le temps augmentent quand on s'en éloigne.
    final detourM = away ? best.offset : 0.0;
    final from = away ? best.along : _along;
    final remainingM = away ? math.max(direct, totalM - from + detourM) : onRouteM;
    final moving = fix.heading != null && (fix.speed ?? 0) > 1;
    return Progress(
      position: away ? LatLon(fix.lat, fix.lon) : best.point,
      heading: moving && away ? fix.heading! : best.bearing,
      alongM: _along,
      offsetM: best.offset,
      remainingM: remainingM,
      remainingS: _remainingSeconds(from) + (detourM * route.durationS / math.max(1, totalM)).round(),
      stepIndex: stepIndex,
      toStepM: math.max(0, _stepAt.isEmpty ? onRouteM : _stepAt[stepIndex] - _along),
      offRoute: _offCount >= _offRouteFixes,
      arrived: !away && (onRouteM <= arrival || (onRouteM < 120 && direct <= arrival)),
    );
  }

  int _nextStep(double along) {
    for (var i = 1; i < _stepAt.length; i++) {
      if (_stepAt[i] > along + 5) return i;
    }
    return math.max(0, route.steps.length - 1);
  }

  int _remainingSeconds(double along) {
    final steps = route.steps;
    if (steps.isEmpty) return (route.durationS * (1 - along / math.max(1, totalM))).round();
    final next = _nextStep(along);
    var seconds = 0.0;
    for (var i = next; i < steps.length; i++) {
      seconds += steps[i].durationS;
    }
    final current = next - 1;
    if (current >= 0) {
      final length = _stepAt[next] - _stepAt[current];
      final left = length > 0 ? ((_stepAt[next] - along) / length).clamp(0.0, 1.0) : 0.0;
      seconds += steps[current].durationS * left;
    }
    return seconds.round();
  }

  _Projection _project(LatLon point, double from, double to) {
    final cos = math.cos(point.lat * math.pi / 180);
    const scale = math.pi / 180 * 6371000;
    var best = _Projection(double.infinity, _along, coords.first, 0);
    for (var i = 0; i < coords.length - 1; i++) {
      if (_cumulative[i + 1] < from || _cumulative[i] > to) continue;
      final a = coords[i], b = coords[i + 1];
      final ax = (a.lon - point.lon) * cos * scale;
      final ay = (a.lat - point.lat) * scale;
      final dx = (b.lon - a.lon) * cos * scale;
      final dy = (b.lat - a.lat) * scale;
      final squared = dx * dx + dy * dy;
      if (squared == 0) continue;
      final t = (-(ax * dx + ay * dy) / squared).clamp(0.0, 1.0);
      final offset = math.sqrt(math.pow(ax + t * dx, 2) + math.pow(ay + t * dy, 2));
      if (offset < best.offset) {
        best = _Projection(
          offset,
          _cumulative[i] + t * (_cumulative[i + 1] - _cumulative[i]),
          LatLon(a.lat + t * (b.lat - a.lat), a.lon + t * (b.lon - a.lon)),
          bearing(a, b),
        );
      }
    }
    return best;
  }
}
