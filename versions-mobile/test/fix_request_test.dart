import 'package:flutter_test/flutter_test.dart';
import 'package:wakacm_mobile/core/models.dart';

void main() {
  test('une adresse à corriger garde ses problèmes, le message et la précision du point', () {
    final place = Landmark.fromJson({
      'id': 7,
      'name': 'Boutik Tanty',
      'address': 'Boutik Tanty, Essos, Yaoundé',
      'category': 'SHOP',
      'lat': 3.86,
      'lon': 11.51,
      'status': 'TO_FIX',
      'accuracyM': 7,
      'fixIssues': ['PHOTO', 'NAME'],
      'fixComment': 'Photo floue',
    });
    expect(place.status, 'TO_FIX');
    expect(place.fixIssues, ['PHOTO', 'NAME']);
    expect(place.fixComment, 'Photo floue');
    expect(place.accuracyM, 7);
    expect(Landmark.fromJson({'id': 1, 'lat': 3.8, 'lon': 11.5}).fixIssues, isEmpty);
  });
}
