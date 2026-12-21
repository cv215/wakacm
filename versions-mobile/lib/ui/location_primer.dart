import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import 'popup.dart';

/// Écran WAKACM montré juste avant la demande d'autorisation d'Android, dans la langue choisie dans l'application.
/// La fenêtre qui suit appartient au téléphone : Android l'affiche dans la langue du téléphone, quelle que soit la
/// langue de l'application (vérifié : même la langue propre à l'application, réglable depuis Android 13, n'y change
/// rien). Cet écran dit donc à l'avance ce qui va être demandé et quoi choisir.
/// Renvoie vrai si la personne veut continuer ; un appui à côté ou le bouton retour valent « Plus tard ».
Future<bool> showLocationPrimer(BuildContext context) async {
  final accepted = await showPopup<bool>(
    context,
    builder: (context) => PopupCard(
      icon: Icons.location_on_rounded,
      pulse: true,
      title: t('mobile.primer.title'),
      text: t('mobile.primer.text'),
      content: [
        PopupPoint(icon: Icons.alt_route_rounded, text: t('mobile.primer.route')),
        PopupPoint(icon: Icons.near_me_rounded, text: t('mobile.primer.nearby')),
        PopupPoint(icon: Icons.record_voice_over_rounded, text: t('mobile.primer.voice')),
        PopupNote(text: t('mobile.primer.system')),
      ],
      action: t('mobile.primer.allow'),
      actionIcon: Icons.my_location_rounded,
      onAction: () => Navigator.of(context).pop(true),
      secondary: t('mobile.primer.later'),
      onSecondary: () => Navigator.of(context).pop(false),
    ),
  );
  return accepted ?? false;
}
