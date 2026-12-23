import 'package:flutter_test/flutter_test.dart';
import 'package:wakacm_mobile/core/geo.dart';

List<String> hits(String text, String query) => highlight(text, query).where((p) => p.hit).map((p) => p.text).toList();

void main() {
  test('met en évidence le mot tapé, sans accents ni majuscules', () {
    expect(hits('Chez Gaetan, Ngousso, Ébang, Yaoundé', 'ebang'), ['Ébang']);
    expect(hits('Laverie Sawa, Ngousso, Yaoundé', 'NGOUS'), ['Ngous']);
    expect(hits('Laverie Sawa, Ngousso, Yaoundé', 'yaounde'), ['Yaoundé']);
  });

  test('ne retient que les débuts de mot et garde le texte entier', () {
    expect(hits('Chez Talla', 'alla'), isEmpty);
    expect(highlight('Chez Talla', 'talla').map((p) => p.text).join(), 'Chez Talla');
    expect(hits('Chez Talla', 'x'), isEmpty);
  });
}
