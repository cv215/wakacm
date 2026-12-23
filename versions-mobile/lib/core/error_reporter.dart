import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

import '../config.dart';
import 'api.dart';

/// Version affichée dans les rapports de panne (pubspec : version).
const appVersion = '1.0.0';

/// Au plus ce nombre de pannes envoyées par lancement : une boucle d'erreurs ne doit pas inonder le serveur.
const _maxReports = 10;

/// Pannes de l'application, comme `core/error-reporter.ts` du site : chaque erreur non gérée (dessin d'un écran,
/// code asynchrone, plateforme) est envoyée au serveur, qui prévient le superadmin par e-mail et sur sa page
/// « Pannes ». Seuls le type d'erreur, son message, la pile d'appels et l'écran sont transmis, jamais ce que la
/// personne a saisi. Les erreurs d'API ne sont pas renvoyées : le serveur connaît déjà les siennes.
class ErrorReporter {
  ErrorReporter._();

  static final instance = ErrorReporter._();

  /// Écran affiché (mis à jour par le routeur), pour savoir où la panne s'est produite.
  String screen = '/';
  final _sent = <String>{};

  /// Branche les trois sources de pannes de Flutter. Les messages restent aussi dans la console en développement.
  void install() {
    final previous = FlutterError.onError;
    FlutterError.onError = (details) {
      previous?.call(details);
      report(details.exception, details.stack);
    };
    PlatformDispatcher.instance.onError = (error, stack) {
      report(error, stack);
      // true : l'erreur est prise en charge, l'application continue au lieu de s'arrêter.
      return true;
    };
  }

  void report(Object error, StackTrace? stack) {
    try {
      if (error is ApiError || error is SocketException || error is TimeoutException || error is http.ClientException) {
        return;
      }
      final kind = error.runtimeType.toString();
      final message = error.toString();
      final key = '$kind:$message';
      if (_sent.contains(key) || _sent.length >= _maxReports) return;
      _sent.add(key);
      unawaited(
        http
            .post(
              Uri.parse('$apiBase/errors'),
              headers: {'Content-Type': 'application/json'},
              body: jsonEncode({
                'source': 'MOBILE',
                'kind': _cut(kind, 200),
                'message': _cut(message, 2000),
                'detail': _cut(stack?.toString() ?? '', 20000),
                'path': _cut(screenOf(screen), 300),
                'appVersion': appVersion,
                'platform': _cut('${Platform.operatingSystem} ${Platform.operatingSystemVersion}', 160),
              }),
            )
            .timeout(const Duration(seconds: 10))
            .then((_) {}, onError: (Object _) {}),
      );
    } catch (_) {
      // Le signalement d'une panne ne doit jamais en provoquer une autre.
    }
  }

  static String _cut(String text, int max) => text.length <= max ? text : text.substring(0, max);
}

/// « /suivi/8f3a…c2 » devient « /suivi/:id » : un lien de partage ou un numéro n'a rien à faire dans un rapport.
String screenOf(String path) => path
    .split('?')
    .first
    .split('/')
    .map((part) => RegExp(r'\d').hasMatch(part) || part.length > 24 ? ':id' : part)
    .join('/');
