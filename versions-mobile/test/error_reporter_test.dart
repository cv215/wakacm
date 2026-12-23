import 'package:flutter_test/flutter_test.dart';
import 'package:wakacm_mobile/core/error_reporter.dart';

void main() {
  test("l'écran signalé ne contient ni identifiant ni lien de partage", () {
    expect(screenOf('/suivi/8f3ac2d1e9b04f7aa1c2d3e4f5a6b7c8'), '/suivi/:id');
    expect(screenOf('/etablissements/42?onglet=avis'), '/etablissements/:id');
    expect(screenOf('/planificateur'), '/planificateur');
  });
}
