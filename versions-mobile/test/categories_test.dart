import 'package:flutter_test/flutter_test.dart';
import 'package:wakacm_mobile/core/categories.dart';

void main() {
  test('un type de lieu propose les lieux proches', () {
    expect(categoryOf('pharmacie'), 'PHARMACY');
    expect(categoryOf('Pharma'), 'PHARMACY');
    expect(categoryOf('pharmacie de garde'), 'PHARMACY');
    expect(categoryOf('Hôpital'), 'HOSPITAL');
    expect(categoryOf('restaurant près de moi'), 'RESTAURANT');
    expect(categoryOf('resto'), 'RESTAURANT');
    expect(categoryOf('boutique'), 'SHOP');
    expect(categoryOf('Boutiques'), 'SHOP');
    expect(categoryOf('station service'), 'FUEL');
    expect(categoryOf('hôtel'), 'HOTEL');
    expect(categoryOf('marché'), 'MARKET');
    expect(categoryOf('université'), 'UNIVERSITY');
    expect(categoryOf('école'), 'SCHOOL');
    expect(categoryOf('nearest pharmacy'), 'PHARMACY');
    expect(categoryOf('phrmacie'), 'PHARMACY');
    expect(categoryOf('restaurent'), 'RESTAURANT');
    expect(categoryOf('boutque'), 'SHOP');
    expect(categoryOf('supermarché'), 'SUPERMARKET');
    expect(categoryOf('super marché'), 'SUPERMARKET');
    expect(categoryOf('chefferie'), 'CHIEFDOM');
    expect(categoryOf('Lamidat'), 'CHIEFDOM');
    expect(categoryOf('carrefour'), 'CROSSROADS');
    expect(categoryOf('rond-point'), 'CROSSROADS');
  });

  test('un nom précis reste une recherche de lieu', () {
    expect(categoryOf('pharmacie bastos'), isNull);
    expect(categoryOf('Hôtel du Marché'), isNull);
    expect(categoryOf('Akwa Palace'), isNull);
    expect(categoryOf('carrefour Warda'), isNull);
    expect(categoryOf('chefferie Bafou'), isNull);
    expect(categoryOf('ph'), isNull);
    expect(categoryOf(''), isNull);
  });
}
