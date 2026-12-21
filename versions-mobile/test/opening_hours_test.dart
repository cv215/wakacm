import 'package:flutter_test/flutter_test.dart';
import 'package:wakacm_mobile/core/opening_hours.dart';

/// Instant donné à l'heure du Cameroun (UTC+1).
DateTime at(String time) => DateTime.parse('2026-12-21T$time:00+01:00');

void main() {
  test('suit l’heure du Cameroun, pas celle du téléphone', () {
    expect(cameroonMinutes(DateTime.utc(2026, 12, 21, 23, 30)), 30);
  });

  test('ouvert entre l’ouverture et la fermeture, fermé à l’heure de fermeture', () {
    expect(openState('08:00', '20:00', at('07:59')), const OpenState(open: false, allDay: false, next: '08:00'));
    expect(openState('08:00', '20:00', at('08:00')), const OpenState(open: true, allDay: false, next: '20:00'));
    expect(openState('08:00', '20:00', at('19:59'))!.open, isTrue);
    expect(openState('08:00', '20:00', at('20:00')), const OpenState(open: false, allDay: false, next: '08:00'));
  });

  test('gère un lieu qui ferme après minuit', () {
    expect(openState('18:00', '02:00', at('23:00'))!.open, isTrue);
    expect(openState('18:00', '02:00', at('01:30'))!.open, isTrue);
    expect(openState('18:00', '02:00', at('02:00'))!.open, isFalse);
    expect(openState('18:00', '02:00', at('12:00'))!.next, '18:00');
  });

  test('ouvert 24 h/24 quand l’ouverture égale la fermeture', () {
    expect(openState('00:00', '00:00', at('03:00')), const OpenState(open: true, allDay: true, next: ''));
  });

  test('n’invente rien sans horaires', () {
    expect(openState(null, null, at('10:00')), isNull);
    expect(openState('08:00', null, at('10:00')), isNull);
  });
}
