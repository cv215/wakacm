import 'package:flutter_test/flutter_test.dart';
import 'package:wakacm_mobile/screens/location_proof_screen.dart';

void main() {
  test('la photo et la position doivent dater de moins de 3 minutes', () {
    final now = DateTime(2026, 12, 23, 10);
    expect(proofStale(now.subtract(const Duration(minutes: 2)), now, now), isFalse);
    expect(proofStale(now.subtract(const Duration(minutes: 4)), now, now), isTrue);
    expect(proofStale(now, now.subtract(const Duration(minutes: 5)), now), isTrue);
    expect(proofStale(null, null, now), isFalse);
  });

  test('le lien part avec un message et la liste se lit comme le site', () {
    expect(
      proofMessage('Ma preuve :', 'https://www.mywakacm.com/preuve/x'),
      'Ma preuve :\nhttps://www.mywakacm.com/preuve/x',
    );
    final proof = MyProof.fromJson({
      'id': 3,
      'lat': 3.9011,
      'lon': 11.5412,
      'accuracyM': 6.0,
      'address': null,
      'takenAt': '2026-12-23T09:28:00Z',
      'active': true,
      'views': 2,
    });
    expect(proof.label, '3.90110, 11.54120');
    expect(proof.active, isTrue);
    expect(ProofLink.fromJson({'url': 'u', 'expiresAt': '2026-12-30T09:28:00Z'}).url, 'u');
  });
}
