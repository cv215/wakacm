import 'dart:async';

import '../core/api.dart';
import '../core/models.dart';
import '../core/network.dart';
import '../core/session.dart';
import '../core/storage.dart';

// Fin d'un trajet terminé hors connexion, gardée puis envoyée au retour du réseau (`core/sync.service.ts`).

class TripSync {
  TripSync._();

  static final TripSync instance = TripSync._();

  void start() {
    Network.instance.addListener(() {
      if (Network.instance.online) unawaited(flush());
    });
    unawaited(flush());
  }

  Future<void> finish({required int tripId, required int distanceM, required bool arrived}) async {
    final finish = {'tripId': tripId, 'distanceM': distanceM, 'arrived': arrived};
    try {
      await _send(finish);
    } catch (error) {
      if (!ApiError.from(error).offline) rethrow;
      final key = Account.key('pendingFinish');
      await Storage.instance.set(key, [...?Storage.instance.get<List<dynamic>>(key), finish]);
    }
  }

  Future<void> flush() async {
    if (!Session.instance.signedIn) return;
    final key = Account.key('pendingFinish');
    final pending = (Storage.instance.get<List<dynamic>>(key) ?? const []).cast<Json>();
    if (pending.isEmpty) return;
    await Storage.instance.remove(key);
    for (final finish in pending) {
      try {
        await this.finish(
          tripId: (finish['tripId'] as num).toInt(),
          distanceM: (finish['distanceM'] as num).toInt(),
          arrived: finish['arrived'] == true,
        );
      } catch (_) {
        // Trajet déjà clos côté serveur : rien à rattraper.
      }
    }
  }

  Future<void> _send(Json finish) => Api.instance.post<void>('/trips/${finish['tripId']}/finish', {
    'distanceM': finish['distanceM'],
    'arrived': finish['arrived'],
  });
}
