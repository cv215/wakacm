import 'package:flutter/foundation.dart';

import '../core/api.dart';

/// Annonce d'une nouvelle fonctionnalité, dans les deux langues (`AnnouncementDtos.View` du serveur).
class Announcement {
  Announcement.fromJson(Map<String, dynamic> j)
    : id = (j['id'] as num).toInt(),
      code = '${j['code']}',
      titleFr = '${j['titleFr'] ?? ''}',
      titleEn = '${j['titleEn'] ?? ''}',
      benefitFr = '${j['benefitFr'] ?? ''}',
      benefitEn = '${j['benefitEn'] ?? ''}',
      howToFr = '${j['howToFr'] ?? ''}',
      howToEn = '${j['howToEn'] ?? ''}',
      hasVideo = j['hasVideo'] == true;

  final int id;
  final String code;
  final String titleFr, titleEn, benefitFr, benefitEn, howToFr, howToEn;
  final bool hasVideo;

  String title(String lang) => lang == 'en' ? titleEn : titleFr;
  String benefit(String lang) => lang == 'en' ? benefitEn : benefitFr;
  String howTo(String lang) => lang == 'en' ? howToEn : howToFr;
}

/// File des annonces à montrer à l'ouverture, comme `announcement.service.ts` du site :
/// une annonce fermée (vidéo regardée ou non) n'est plus remontrée.
class Announcements {
  Announcements._();

  static final Announcements instance = Announcements._();

  DateTime? _checkedAt;

  /// Vrai pendant qu'une annonce est à l'écran : on n'en empile pas une seconde.
  bool showing = false;

  /// Au plus une vérification toutes les 5 minutes, sauf [force] (retour dans l'application).
  Future<List<Announcement>> pending({bool force = false}) async {
    final last = _checkedAt;
    if (showing || (!force && last != null && DateTime.now().difference(last) < const Duration(minutes: 5))) {
      return const [];
    }
    _checkedAt = DateTime.now();
    try {
      final list = await Api.instance.get<List<dynamic>>('/announcements/pending');
      return [for (final item in list) Announcement.fromJson((item as Map).cast<String, dynamic>())];
    } catch (_) {
      return const [];
    }
  }

  /// Depuis une notification : l'annonce du même titre, même déjà vue, sinon la plus récente.
  Future<Announcement?> find(String? title) async {
    try {
      final list = [
        for (final item in await Api.instance.get<List<dynamic>>('/announcements'))
          Announcement.fromJson((item as Map).cast<String, dynamic>()),
      ];
      return list.where((a) => a.titleFr == title || a.titleEn == title).firstOrNull ?? list.firstOrNull;
    } catch (_) {
      return null;
    }
  }

  Future<void> seen(Announcement a) async {
    try {
      await Api.instance.post<void>('/announcements/${a.id}/seen');
    } catch (e) {
      debugPrint('annonce ${a.id} : $e');
    }
  }

  Uri videoUrl(Announcement a) => Api.instance.url('/announcements/${a.id}/video');
}
