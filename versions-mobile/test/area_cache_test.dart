import 'package:flutter_test/flutter_test.dart';
import 'package:wakacm_mobile/core/area_cache.dart';
import 'package:wakacm_mobile/core/geo.dart';

void main() {
  const box = Bounds(4, 9.6, 4.1, 9.7);

  test('une zone chargée sert tant que la carte reste dedans, au même niveau de détail', () {
    var now = DateTime(2026);
    final cache = AreaCache<String>(const Duration(minutes: 1), now: () => now);
    cache.put(padBounds(box, 0.25), 'lieux', level: 3);
    expect(cache.find(const Bounds(4.01, 9.61, 4.11, 9.71), level: 3), 'lieux');
    expect(cache.find(box, level: 2), isNull);
    expect(cache.find(const Bounds(4.2, 9.6, 4.3, 9.7), level: 3), isNull);
    now = now.add(const Duration(seconds: 61));
    expect(cache.find(box, level: 3), isNull);
  });

  test('niveaux de détail identiques à ceux du serveur', () {
    expect(detailLevel(const Bounds(4, 9.6, 4.02, 9.62)), 2);
    expect(detailLevel(const Bounds(4, 9.6, 4.05, 9.65)), 3);
    expect(detailLevel(const Bounds(4, 9.6, 4.2, 9.8)), 4);
    expect(detailLevel(const Bounds(4, 9.6, 4.3, 9.9)), isNull);
  });
}
