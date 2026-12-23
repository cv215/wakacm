import 'package:flutter/foundation.dart';

import 'api.dart';
import 'models.dart';
import 'storage.dart';

/// Libellés et icône d'une catégorie ajoutée par l'administration.
class CustomCategory {
  const CustomCategory({required this.fr, required this.en, required this.icon});

  final String fr;
  final String en;
  final String icon;
}

/// Catégories proposées quand on renseigne un lieu, comme `place-categories.ts` du site.
/// La dernière liste reçue sert hors connexion ; une catégorie retirée reste nommée sur les lieux qui la portent.
class PlaceCategories extends ChangeNotifier {
  PlaceCategories._();

  static final PlaceCategories instance = PlaceCategories._();

  List<String> _codes = [];
  final Map<String, CustomCategory> custom = {};
  DateTime? _loadedAt;

  /// Codes actifs dans l'ordre du serveur ; à défaut, la liste intégrée.
  List<String> get codes => _codes.isEmpty ? landmarkCategories : _codes;

  void init() => _read(Storage.instance.get<List<dynamic>>('categories') ?? const []);

  /// Au plus une fois par minute, sauf [force].
  Future<void> load({bool force = false}) async {
    final last = _loadedAt;
    if (!force && last != null && DateTime.now().difference(last) < const Duration(minutes: 1)) return;
    try {
      final list = await Api.instance.get<List<dynamic>>('/landmark-categories');
      _loadedAt = DateTime.now();
      _read(list);
      await Storage.instance.set('categories', list);
      notifyListeners();
    } catch (_) {
      // Hors connexion : la dernière liste connue reste proposée.
    }
  }

  void _read(List<dynamic> raw) {
    final list = raw.whereType<Map>().map((m) => m.cast<String, dynamic>()).toList();
    if (list.isEmpty) return;
    _codes = [for (final c in list) '${c['code']}'];
    for (final c in list.where((c) => c['custom'] == true)) {
      custom['${c['code']}'] = CustomCategory(
        fr: '${c['labelFr'] ?? c['code']}',
        en: '${c['labelEn'] ?? c['labelFr'] ?? c['code']}',
        icon: '${c['icon'] ?? 'pin'}',
      );
    }
  }
}
