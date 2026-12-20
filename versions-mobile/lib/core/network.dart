import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/foundation.dart';

/// Réseau disponible ou non, comme `network.service.ts` (événements online / offline du navigateur).
class Network extends ChangeNotifier {
  Network._();

  static final Network instance = Network._();

  bool online = true;

  Future<void> init() async {
    final connectivity = Connectivity();
    _apply(await connectivity.checkConnectivity());
    connectivity.onConnectivityChanged.listen(_apply);
  }

  void _apply(List<ConnectivityResult> results) {
    final next = results.any((r) => r != ConnectivityResult.none);
    if (next == online) return;
    online = next;
    notifyListeners();
  }
}
