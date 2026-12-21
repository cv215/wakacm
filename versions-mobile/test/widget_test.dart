import 'package:flutter_test/flutter_test.dart';
import 'package:wakacm_mobile/config.dart';
import 'package:wakacm_mobile/ui/forms.dart';

void main() {
  test("l'application parle à la même API que le site", () {
    expect(Uri.parse(apiBase).host, 'api.mywakacm.com');
    expect(Uri.parse(appUrl).host, 'www.mywakacm.com');
    expect(Uri.parse(apiBase).path, '/api/v1');
  });

  test('numéro camerounais normalisé comme sur le site', () {
    expect(normalizePhone('6 99 00 11 22'), '+237699001122');
    expect(normalizePhone('233 44 55 66'), '+237233445566');
    expect(normalizePhone('+33 6 12 34 56 78'), '+33612345678');
  });
}
