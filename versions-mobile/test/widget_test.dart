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

  test('le lien Ouimoon transporte la destination', () {
    final link = taxiLink(
      destName: 'Akwa Palace Hotel, Akwa',
      destLat: 4.0511,
      destLon: 9.6953,
      fromLat: 4.0435,
      fromLon: 9.6966,
    );
    expect(link.host, 'ouimoon.com');
    expect(link.queryParameters['source'], 'mywakacm');
    expect(link.queryParameters['dest_name'], 'Akwa Palace Hotel, Akwa');
    expect(link.queryParameters['dest_lat'], '4.051100');
    expect(link.queryParameters['from_lon'], '9.696600');
  });
}
