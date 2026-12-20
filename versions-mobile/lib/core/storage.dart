import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// Stockage local, comme `core/storage.ts` du site : noms préfixés « wakacm. », valeurs en JSON, et aucune erreur
/// de lecture ne doit bloquer l'application.
class Storage {
  Storage._(this._prefs);

  static late Storage instance;
  final SharedPreferences _prefs;

  static Future<void> init() async => instance = Storage._(await SharedPreferences.getInstance());

  T? get<T>(String key) {
    final raw = _prefs.getString('wakacm.$key');
    if (raw == null) return null;
    try {
      return jsonDecode(raw) as T;
    } catch (_) {
      return null;
    }
  }

  Future<void> set(String key, Object? value) => _prefs.setString('wakacm.$key', jsonEncode(value));

  Future<void> remove(String key) => _prefs.remove('wakacm.$key');
}

/// Compte ouvert sur ce téléphone. 0 signifie « aucun compte », par exemple après une déconnexion.
/// Les données d'un compte sont rangées sous un nom qui lui est propre : un autre compte ne les lit jamais.
class Account {
  Account._();

  static int get id => Storage.instance.get<int>('account') ?? 0;

  static Future<void> use(int id) => Storage.instance.set('account', id);

  static String key(String name) => '$name.$id';
}
