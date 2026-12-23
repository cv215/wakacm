import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

import '../config.dart';
import 'models.dart';

/// Essais restants, ou attente imposée après trop d'essais ratés.
class Attempt {
  Attempt.fromJson(Json j)
    : retryAfterS = (j['retryAfterS'] as num?)?.toInt() ?? 0,
      attemptsLeft = (j['attemptsLeft'] as num?)?.toInt() ?? 0,
      nextPauseS = (j['nextPauseS'] as num?)?.toInt() ?? 0;
  final int retryAfterS;
  final int attemptsLeft;
  final int nextPauseS;
}

/// Erreur d'API portant un code stable, traduit par l'interface (comme `ApiError` du site).
class ApiError implements Exception {
  ApiError(this.status, this.code, {this.fields = const {}, this.attempt});

  final int status;
  final String code;
  final Map<String, String> fields;
  final Attempt? attempt;

  /// Pas de réponse du serveur : téléphone hors connexion ou service injoignable.
  bool get offline => status == 0 || status == 504;

  static ApiError from(Object error) {
    if (error is ApiError) return error;
    if (error is SocketException ||
        error is http.ClientException ||
        error is TimeoutException ||
        error is HandshakeException) {
      return ApiError(0, 'OFFLINE');
    }
    return ApiError(500, 'INTERNAL_ERROR');
  }

  @override
  String toString() => 'ApiError($status, $code)';
}

/// Réponses du relais pendant que le serveur se réveille (hébergement gratuit mis en veille).
const _waking = [502, 503, 504];

/// Demandes sans effet si elles sont rejouées : on peut les retenter pendant le réveil du serveur.
const _retryWhileWaking = ['/auth/login', '/auth/refresh', '/features'];
const _wakeLimit = Duration(seconds: 150);

/// Client de l'API WAKACM : mêmes adresses et même comportement que `core/api.ts` et `auth.interceptor.ts` du site.
///
/// Le jeton de rafraîchissement est un cookie posé par le serveur sur `/api/v1/auth`. Le site le laisse au navigateur ;
/// ici, il est rangé dans le coffre chiffré du téléphone et renvoyé seulement aux adresses `/auth/...`.
class Api {
  Api._();

  static final Api instance = Api._();

  final http.Client _client = http.Client();
  final FlutterSecureStorage _vault = const FlutterSecureStorage();
  final Map<String, String> _cookies = {};

  String? accessToken;

  /// Fournis par la session : rafraîchir le jeton, savoir si un compte est ouvert, réagir à une session perdue.
  Future<bool> Function()? refresh;
  bool Function()? signedIn;
  void Function()? sessionLost;
  void Function()? passwordChangeRequired;

  Future<void> init() async {
    try {
      final saved = await _vault.read(key: 'cookies');
      if (saved != null) _cookies.addAll((jsonDecode(saved) as Map).cast<String, String>());
    } catch (_) {
      // Coffre illisible (réinstallation, sauvegarde restaurée) : il faudra simplement se reconnecter.
    }
  }

  Future<T> get<T>(String path, [Map<String, Object?> query = const {}]) => _run<T>('GET', path, query: query);

  Future<T> post<T>(String path, [Object? body = const {}]) => _run<T>('POST', path, body: body);

  Future<T> put<T>(String path, Object? body) => _run<T>('PUT', path, body: body);

  Future<void> delete(String path, [Object? body]) => _run<void>('DELETE', path, body: body);

  /// Envoie une photo, déjà réduite au moment du choix (1 600 px, JPEG), comme le fait le site.
  Future<T> upload<T>(String path, File photo) => _run<T>('POST', path, file: photo);

  /// Formulaire avec une photo sous un autre nom de champ et des valeurs (preuve de position).
  Future<T> form<T>(String path, File photo, {required String field, Map<String, String> fields = const {}}) =>
      _run<T>('POST', path, file: photo, form: (field: field, fields: fields));

  /// Adresse d'une image servie par l'API (photo d'un lieu, d'un signalement).
  Uri url(String path, [Map<String, Object?> query = const {}]) => _uri(path, query);

  Map<String, String> get imageHeaders => {if (accessToken != null) 'Authorization': 'Bearer $accessToken'};

  Future<T> _run<T>(
    String method,
    String path, {
    Object? body,
    Map<String, Object?> query = const {},
    File? file,
    _Form? form,
  }) async {
    final auth = path.startsWith('/auth/');
    try {
      return await _withWake<T>(method, path, body, query, file, auth ? null : accessToken, form);
    } on ApiError catch (error) {
      if (auth) rethrow;
      if (error.status == 403 && error.code == 'PASSWORD_CHANGE_REQUIRED') passwordChangeRequired?.call();
      if (error.status != 401 || !(signedIn?.call() ?? false)) rethrow;
      final renewed = await (refresh?.call() ?? Future.value(false));
      if (!renewed) {
        sessionLost?.call();
        rethrow;
      }
      return _withWake<T>(method, path, body, query, file, accessToken, form);
    }
  }

  Future<T> _withWake<T>(
    String method,
    String path,
    Object? body,
    Map<String, Object?> query,
    File? file,
    String? token, [
    _Form? form,
  ]) async {
    final until = DateTime.now().add(_wakeLimit);
    var wait = const Duration(seconds: 2);
    while (true) {
      try {
        return await _send<T>(method, path, body, query, file, token, form);
      } on ApiError catch (error) {
        // Une réponse 502/503/504 vient du relais : le réseau marche, c'est le serveur qui démarre.
        final waking = _waking.contains(error.status);
        if (!waking || !_retryWhileWaking.contains(path) || DateTime.now().add(wait).isAfter(until)) rethrow;
        await Future<void>.delayed(wait);
        wait = Duration(milliseconds: (wait.inMilliseconds * 1.5).clamp(0, 8000).round());
      }
    }
  }

  Uri _uri(String path, Map<String, Object?> query) {
    final params = <String, String>{
      for (final entry in query.entries)
        if (entry.value != null && '${entry.value}' != '') entry.key: '${entry.value}',
    };
    return Uri.parse('$apiBase$path').replace(queryParameters: params.isEmpty ? null : params);
  }

  Future<T> _send<T>(
    String method,
    String path,
    Object? body,
    Map<String, Object?> query,
    File? file,
    String? token, [
    _Form? form,
  ]) async {
    final http.BaseRequest request;
    if (file != null) {
      request = http.MultipartRequest(method, _uri(path, query))
        ..fields.addAll(form?.fields ?? const {})
        ..files.add(await http.MultipartFile.fromPath(form?.field ?? 'file', file.path, filename: 'photo.jpg'));
    } else {
      final plain = http.Request(method, _uri(path, query));
      if (body != null && method != 'GET') {
        plain.headers['Content-Type'] = 'application/json';
        plain.body = jsonEncode(body);
      }
      request = plain;
    }
    request.headers['Accept'] = 'application/json';
    request.headers['User-Agent'] = '$userAgent (${Platform.operatingSystem})';
    if (token != null) request.headers['Authorization'] = 'Bearer $token';
    if (path.startsWith('/auth/') && _cookies.isNotEmpty) {
      request.headers['Cookie'] = _cookies.entries.map((c) => '${c.key}=${c.value}').join('; ');
    }

    final http.Response response;
    try {
      response = await http.Response.fromStream(await _client.send(request).timeout(const Duration(seconds: 90)));
    } catch (error) {
      throw ApiError.from(error);
    }
    await _keepCookies(response);

    final text = utf8.decode(response.bodyBytes);
    final decoded = text.isEmpty ? null : _tryJson(text);
    if (response.statusCode >= 200 && response.statusCode < 300) return decoded as T;
    if (response.statusCode == 504) throw ApiError(504, 'OFFLINE');
    final error = decoded is Map ? decoded.cast<String, dynamic>() : const <String, dynamic>{};
    throw ApiError(
      response.statusCode,
      error['code'] as String? ?? 'INTERNAL_ERROR',
      fields: ((error['fields'] as Map?) ?? const {}).map((k, v) => MapEntry('$k', '$v')),
      attempt: error['attempt'] is Map ? Attempt.fromJson((error['attempt'] as Map).cast<String, dynamic>()) : null,
    );
  }

  Object? _tryJson(String text) {
    try {
      return jsonDecode(text);
    } catch (_) {
      return text;
    }
  }

  /// Les en-têtes Set-Cookie arrivent réunis par des virgules ; une date d'expiration en contient aussi.
  Future<void> _keepCookies(http.Response response) async {
    final header = response.headers['set-cookie'];
    if (header == null) return;
    var changed = false;
    for (final cookie in header.split(RegExp(r',(?=\s*[A-Za-z0-9_\-]+=)'))) {
      final parts = cookie.split(';').map((p) => p.trim()).toList();
      final equal = parts.first.indexOf('=');
      if (equal <= 0) continue;
      final name = parts.first.substring(0, equal);
      final value = parts.first.substring(equal + 1);
      final removed = value.isEmpty || parts.any((p) => p.toLowerCase() == 'max-age=0');
      if (removed) {
        changed |= _cookies.remove(name) != null;
      } else if (_cookies[name] != value) {
        _cookies[name] = value;
        changed = true;
      }
    }
    if (changed) await _vault.write(key: 'cookies', value: jsonEncode(_cookies));
  }
}

typedef _Form = ({String field, Map<String, String> fields});
