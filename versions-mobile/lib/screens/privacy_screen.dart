import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';

/// Confidentialité et sécurité, mêmes engagements que la page « Mentions légales » du site : chacun correspond à une
/// mesure réelle du serveur (HTTPS, empreintes BCrypt et SHA-256, limite des tentatives, effacement du compte).
class PrivacyScreen extends StatelessWidget {
  const PrivacyScreen({super.key});

  static const _items = [
    (Icons.lock_outline_rounded, 'privacy.transitTitle', 'privacy.transit'),
    (Icons.key_rounded, 'privacy.passwordTitle', 'privacy.password'),
    (Icons.verified_user_outlined, 'privacy.sessionsTitle', 'privacy.sessions'),
    (Icons.shield_outlined, 'privacy.attacksTitle', 'privacy.attacks'),
    (Icons.location_on_outlined, 'privacy.locationTitle', 'privacy.location'),
    (Icons.delete_outline_rounded, 'privacy.controlTitle', 'privacy.control'),
    (Icons.groups_outlined, 'privacy.accessTitle', 'privacy.access'),
  ];

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: I18n.instance,
    builder: (context, _) {
      final p = Palette.of(context);
      return Scaffold(
        appBar: AppBar(title: Text(t('mobile.privacy'))),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
          children: [
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Palette.green, Palette.greenDark],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                borderRadius: BorderRadius.circular(20),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(Icons.verified_user_rounded, color: Colors.white, size: 34),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          t('privacy.title'),
                          style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800),
                        ),
                        const SizedBox(height: 6),
                        Text(t('privacy.intro'), style: const TextStyle(color: Colors.white, height: 1.4)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            for (final (icon, title, text) in _items)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Material(
                  color: p.card,
                  borderRadius: BorderRadius.circular(16),
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        IconTile(icon, size: 40),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(t(title), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15.5)),
                              const SizedBox(height: 4),
                              Text(t(text), style: TextStyle(color: p.muted, height: 1.4)),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      );
    },
  );
}
