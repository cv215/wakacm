import 'dart:ui' show PlatformDispatcher;

import 'package:material_ui/material_ui.dart';

import '../core/session.dart';
import '../core/storage.dart';
import 'popup.dart';
import 'theme.dart';

/// Vrai tant que personne n'a choisi de langue sur ce téléphone (premier lancement).
bool get languageNeverChosen => Storage.instance.get<String>('lang') == null;

/// Choix de la langue au premier lancement, avant la connexion ou l'inscription. Le titre est écrit dans les deux
/// langues ; la langue du téléphone est proposée en premier. Tout le reste de l'application suit ce choix.
Future<void> showLanguagePicker(BuildContext context) async {
  final device = PlatformDispatcher.instance.locale.languageCode == 'en' ? 'en' : 'fr';
  final chosen = await showPopup<String>(
    context,
    dismissible: false,
    builder: (context) => PopupCard(
      icon: Icons.translate_rounded,
      title: 'Choisissez votre langue\nChoose your language',
      content: [
        for (final (code, name, hint) in [
          ('fr', 'Français', 'Toute l’application en français'),
          ('en', 'English', 'The whole app in English'),
        ]..sort((a, b) => a.$1 == device ? -1 : (b.$1 == device ? 1 : 0)))
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: _LanguageTile(
              code: code,
              name: name,
              hint: hint,
              suggested: code == device,
              onTap: () => Navigator.of(context).pop(code),
            ),
          ),
        const SizedBox(height: 4),
      ],
    ),
  );
  await Preferences.setLanguage(chosen ?? device);
}

class _LanguageTile extends StatelessWidget {
  const _LanguageTile({
    required this.code,
    required this.name,
    required this.hint,
    required this.suggested,
    required this.onTap,
  });

  final String code;
  final String name;
  final String hint;
  final bool suggested;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Material(
      color: suggested ? p.primarySoft : p.card,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(color: suggested ? Palette.green : p.border, width: suggested ? 2 : 1),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
          child: Row(
            children: [
              Container(
                width: 48,
                height: 48,
                alignment: Alignment.center,
                decoration: BoxDecoration(shape: BoxShape.circle, color: suggested ? Palette.green : p.primarySoft),
                child: Text(
                  code.toUpperCase(),
                  style: TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 16,
                    color: suggested ? Colors.white : p.primary,
                  ),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(name, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 2),
                    Text(hint, style: TextStyle(fontSize: 13.5, color: p.muted)),
                  ],
                ),
              ),
              Icon(Icons.arrow_forward_rounded, color: suggested ? Palette.green : p.muted),
            ],
          ),
        ),
      ),
    );
  }
}
