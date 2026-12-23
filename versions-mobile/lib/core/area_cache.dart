import 'dart:math' as math;

import 'geo.dart';

/// Agrandit une zone de [ratio] de chaque côté : un petit déplacement de la carte reste dans la zone déjà chargée.
Bounds padBounds(Bounds box, double ratio) {
  final dLat = (box.north - box.south) * ratio;
  final dLon = (box.east - box.west) * ratio;
  return Bounds(box.south - dLat, box.west - dLon, box.north + dLat, box.east + dLon);
}

double boundsSpan(Bounds box) => math.max(box.north - box.south, box.east - box.west);

/// Niveau de détail des grands lieux (repris de PlaceService.onMap) ; null quand la zone est trop vaste.
int? detailLevel(Bounds box) {
  final span = boundsSpan(box);
  return span > 0.25
      ? null
      : span > 0.08
      ? 4
      : span > 0.03
      ? 3
      : 2;
}

bool _contains(Bounds outer, Bounds inner) =>
    outer.south <= inner.south && outer.west <= inner.west && outer.north >= inner.north && outer.east >= inner.east;

/// Mémoire courte des zones déjà chargées, comme `map/area-cache.ts` : déplacer la carte dans une zone connue ne
/// relance aucun appel au serveur. [level] distingue les niveaux de détail.
class AreaCache<T> {
  AreaCache(this.ttl, {this.max = 12, DateTime Function()? now}) : _now = now ?? DateTime.now;

  final Duration ttl;
  final int max;
  final DateTime Function() _now;
  final _entries = <({Bounds box, int level, DateTime at, T value})>[];

  T? find(Bounds box, {int level = 0}) {
    final limit = _now().subtract(ttl);
    _entries.removeWhere((entry) => entry.at.isBefore(limit));
    for (final entry in _entries) {
      if (entry.level == level && _contains(entry.box, box)) return entry.value;
    }
    return null;
  }

  void put(Bounds box, T value, {int level = 0}) {
    _entries.insert(0, (box: box, level: level, at: _now(), value: value));
    if (_entries.length > max) _entries.removeRange(max, _entries.length);
  }
}
