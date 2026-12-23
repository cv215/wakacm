import 'package:flutter_test/flutter_test.dart';
import 'package:wakacm_mobile/planner/location_help.dart';

void main() {
  test('la cause du refus choisit les étapes et le bouton', () {
    expect(helpCause('GPS_DENIED', 'forever'), 'forever');
    expect(helpCause('GPS_DENIED', 'dismissed'), 'dismissed');
    expect(helpCause('GPS_UNAVAILABLE', 'service'), 'service');
    expect(helpCause('GPS_TIMEOUT', null), 'notFound');
    expect(helpCause('OUTSIDE_COVERAGE', null), 'outside');
    expect(helpFix('forever'), LocationFix.appSettings);
    expect(helpFix('service'), LocationFix.locationSettings);
    expect(helpFix('dismissed'), LocationFix.ask);
    expect(helpFix('notFound'), LocationFix.retry);
    expect(helpSteps('forever').last, 'mobile.locHelp.back');
    expect(helpSteps('notFound'), isEmpty);
  });
}
