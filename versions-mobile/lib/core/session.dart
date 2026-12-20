import 'dart:async';

import 'package:flutter/foundation.dart';

import 'api.dart';
import 'i18n.dart';
import 'models.dart';
import 'storage.dart';

/// Thème clair ou sombre, gardé sur le téléphone (règle de `theme.service.ts` : clair par défaut).
class ThemeController extends ChangeNotifier {
  ThemeController._();

  static final ThemeController instance = ThemeController._();

  bool dark = false;

  void init() => dark = Storage.instance.get<String>('theme') == 'dark';

  void use(String theme) {
    final next = theme == 'dark';
    if (next == dark) return;
    dark = next;
    Storage.instance.set('theme', theme);
    notifyListeners();
  }
}

/// Fonctionnalités actives, décidées par le serveur. La dernière réponse sert hors connexion (`feature.service.ts`).
class Features extends ChangeNotifier {
  Features._();

  static final Features instance = Features._();

  Map<String, Map<String, num>> _active = {};

  void init() {
    final saved = Storage.instance.get<Map<String, dynamic>>('features') ?? {};
    _active = _read(saved);
  }

  Future<void> load() async {
    try {
      final response = await Api.instance.get<Map<String, dynamic>>('/features');
      final features = (response['features'] as Map?)?.cast<String, dynamic>() ?? {};
      _active = _read(features);
      await Storage.instance.set('features', features);
      notifyListeners();
    } catch (_) {
      // Hors connexion : on garde la dernière configuration connue.
    }
  }

  bool enabled(String code) => _active.containsKey(code);

  num config(String code, String key, num fallback) => _active[code]?[key] ?? fallback;

  static Map<String, Map<String, num>> _read(Map<String, dynamic> raw) =>
      raw.map((code, config) => MapEntry(code, ((config as Map?) ?? const {}).map((k, v) => MapEntry('$k', v as num))));
}

/// Session de la personne : mêmes règles que `auth.service.ts` du site.
/// Le jeton d'accès reste en mémoire ; le jeton de rafraîchissement est dans le coffre du téléphone (voir Api).
class Session extends ChangeNotifier {
  Session._();

  static final Session instance = Session._();

  final Api _api = Api.instance;
  Future<bool>? _refreshing;
  Profile? user;

  bool get signedIn => user != null;

  /// Rétablit la session au démarrage. L'application s'ouvre tout de suite avec le dernier profil connu, sans attendre
  /// le serveur (qui peut mettre longtemps à se réveiller) ; la vérification suit en fond.
  Future<void> restore() async {
    _api
      ..refresh = refresh
      ..signedIn = (() => signedIn)
      ..sessionLost = sessionLost;
    final cached = Account.id != 0 ? Storage.instance.get<Map<String, dynamic>>(Account.key('user')) : null;
    if (cached != null) {
      user = Profile.fromJson(cached);
      // Hors connexion, le profil connu reste utilisable : l'erreur réseau est simplement ignorée.
      unawaited(
        refresh()
            .then((valid) async {
              if (!valid) await clear();
            })
            .catchError((Object _) {}),
      );
    }
    unawaited(Features.instance.load());
  }

  Future<void> login(String email, String password) async {
    await _accept(TokenResponse.fromJson(await _api.post<Json>('/auth/login', {'email': email, 'password': password})));
  }

  Future<void> register(Map<String, String> form) async {
    await _accept(
      TokenResponse.fromJson(await _api.post<Json>('/auth/register', {...form, 'language': I18n.instance.lang})),
    );
  }

  /// Vrai si la session est valide, faux si elle a expiré. Une panne réseau lève une erreur.
  Future<bool> refresh() => _refreshing ??= _doRefresh().whenComplete(() => _refreshing = null);

  Future<void> logout() async {
    try {
      await _api.post<void>('/auth/logout', {'accountId': Account.id});
    } catch (_) {
      // Hors connexion : la session se ferme quand même sur ce téléphone.
    } finally {
      await clear();
      await Features.instance.load();
    }
  }

  Future<void> sessionLost() => clear();

  Future<void> setUser(Profile profile) async {
    await Account.use(profile.id);
    user = profile;
    await Storage.instance.set(Account.key('user'), profile.raw);
    I18n.instance.use(profile.language);
    ThemeController.instance.use(profile.theme);
    notifyListeners();
  }

  /// Écrans qui gardent des données du compte en mémoire (planificateur, guidage) : vidés à la déconnexion.
  final List<VoidCallback> onClear = [];

  Future<void> clear() async {
    for (final forget in onClear) {
      forget();
    }
    _api.accessToken = null;
    user = null;
    // Les trajets enregistrés appartiennent au compte : ils ne restent pas sur un appareil partagé.
    for (final key in ['user', 'routes', 'pendingFinish']) {
      await Storage.instance.remove(Account.key(key));
    }
    await Account.use(0);
    notifyListeners();
  }

  Future<bool> _doRefresh() async {
    final accountId = Account.id;
    if (accountId == 0) return false;
    try {
      final response = TokenResponse.fromJson(await _api.post<Json>('/auth/refresh', {'accountId': accountId}));
      _api.accessToken = response.accessToken;
      await setUser(response.user);
      return true;
    } on ApiError catch (error) {
      if (error.status == 401) return false;
      rethrow;
    }
  }

  Future<void> _accept(TokenResponse response) async {
    _api.accessToken = response.accessToken;
    await setUser(response.user);
    await Features.instance.load();
  }
}

/// Langue et thème : appliqués tout de suite, puis enregistrés dans le compte s'il y en a un (`preferences.service.ts`).
class Preferences {
  Preferences._();

  static Future<void> setLanguage(String language) async {
    I18n.instance.use(language);
    await _persist({'language': language});
  }

  static Future<void> toggleTheme() async {
    final theme = ThemeController.instance.dark ? 'light' : 'dark';
    ThemeController.instance.use(theme);
    await _persist({'theme': theme});
  }

  static Future<void> save(Json changes) async {
    final user = Session.instance.user!;
    final merged = {...user.raw, ...changes};
    final body = {
      for (final key in ['firstName', 'lastName', 'phone', 'language', 'theme', 'historyRetentionDays'])
        key: merged[key],
    };
    await Session.instance.setUser(Profile.fromJson(await Api.instance.put<Json>('/users/me', body)));
  }

  static Future<void> _persist(Json changes) async {
    final user = Session.instance.user;
    if (user == null || user.mustChangePassword) return;
    try {
      await save(changes);
    } catch (_) {
      // Le choix reste appliqué sur le téléphone.
    }
  }
}
