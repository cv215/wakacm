import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:wakacm_mobile/announcements/announcements.dart';
import 'package:wakacm_mobile/core/i18n.dart';
import 'package:wakacm_mobile/core/place_categories.dart';
import 'package:wakacm_mobile/ui/icons.dart';

void main() {
  test('une annonce se lit dans la langue de la personne', () {
    final a = Announcement.fromJson({
      'id': 4,
      'code': 'TAXI',
      'titleFr': 'Commandez un taxi',
      'titleEn': 'Book a taxi',
      'benefitFr': 'Plus besoin de conduire.',
      'benefitEn': 'No need to drive.',
      'howToFr': 'Démarrez un trajet en voiture.',
      'howToEn': 'Start a car route.',
      'hasVideo': true,
    });
    expect(a.title('fr'), 'Commandez un taxi');
    expect(a.title('en'), 'Book a taxi');
    expect(a.howTo('en'), 'Start a car route.');
    expect(a.hasVideo, isTrue);
  });

  test('une catégorie ajoutée par l’administration porte son nom et son icône', () {
    PlaceCategories.instance.custom['SALLE_DE_FETE'] = const CustomCategory(
      fr: 'Salle de fête',
      en: 'Party hall',
      icon: 'star',
    );
    final i18n = I18n.instance;
    final before = i18n.lang;
    i18n.lang = 'fr';
    expect(i18n.code('category', 'SALLE_DE_FETE'), 'Salle de fête');
    i18n.lang = 'en';
    expect(i18n.code('category', 'SALLE_DE_FETE'), 'Party hall');
    i18n.lang = before;
    expect(categoryIcon('SALLE_DE_FETE'), Icons.star_rounded);
    expect(categoryIcon('INCONNUE'), Icons.place_rounded);
  });
}
