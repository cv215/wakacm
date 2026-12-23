import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import '../core/session.dart';
import '../screens/notifications_screen.dart';
import '../ui/brand.dart';
import '../ui/theme.dart';

/// Menu latéral (bouton « trois traits » de l'accueil), mêmes entrées que le menu du site (`layouts/shell.ts`) :
/// une entrée liée à une fonctionnalité désactivée par l'administration n'apparaît pas.
class AppDrawer extends StatelessWidget {
  const AppDrawer({super.key, required this.location});

  /// Écran affiché sous le menu, pour mettre son entrée en évidence.
  final String location;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([I18n.instance, Features.instance, Session.instance, NotificationStore.instance]),
    builder: (context, _) {
      final p = Palette.of(context);
      final user = Session.instance.user;
      final on = Features.instance.enabled;
      final unread = NotificationStore.instance.unread;

      // Les onglets se remplacent (go), les autres écrans s'ouvrent par-dessus (push) avec un retour.
      Widget entry(IconData icon, String label, String path, {bool tab = false, int badge = 0}) {
        final selected = tab && location.startsWith(path.split('?').first) && !path.contains('?');
        return _Entry(
          icon: icon,
          label: label,
          selected: selected,
          badge: badge,
          onTap: () {
            Navigator.of(context).pop();
            tab ? context.go(path) : context.push(path);
          },
        );
      }

      return Drawer(
        backgroundColor: p.background,
        width: MediaQuery.sizeOf(context).width * 0.82,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _Header(name: user == null ? '' : '${user.firstName} ${user.lastName}'.trim(), email: user?.email ?? ''),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.symmetric(vertical: 10),
                children: [
                  entry(Icons.map_rounded, t('mobile.home'), '/planificateur', tab: true),
                  if (on('NEARBY')) entry(Icons.explore_rounded, t('nav.nearby'), '/a-proximite', tab: true),
                  if (on('FAVORITES')) entry(Icons.favorite_rounded, t('nav.favorites'), '/favoris', tab: true),
                  if (on('HISTORY')) entry(Icons.history_rounded, t('nav.history'), '/historique'),
                  if (on('TOURISM') && on('NEARBY'))
                    entry(Icons.photo_camera_outlined, t('nav.tourism'), '/a-proximite?categorie=TOURISM', tab: true),
                  const _Divider(),
                  if (on('REPORTS')) entry(Icons.campaign_outlined, t('nav.reports'), '/signalements'),
                  if (on('CONTRIBUTIONS'))
                    entry(Icons.add_location_alt_outlined, t('nav.contributions'), '/contributions'),
                  if (on('LOCATION_PROOF')) entry(Icons.verified_user_rounded, t('nav.proof'), '/prouver-ma-position'),
                  if (on('OFFLINE_MAPS'))
                    entry(Icons.download_for_offline_outlined, t('nav.offline'), '/hors-connexion'),
                  if (on('NOTIFICATIONS'))
                    entry(Icons.notifications_outlined, t('nav.notifications'), '/notifications', badge: unread),
                  const _Divider(),
                  entry(Icons.person_outline_rounded, t('nav.profile'), '/profil', tab: true),
                  entry(Icons.verified_user_outlined, t('mobile.privacy'), '/confidentialite'),
                ],
              ),
            ),
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: _Entry(
                  icon: Icons.logout_rounded,
                  label: t('auth.logout'),
                  color: Palette.danger,
                  onTap: () {
                    Navigator.of(context).pop();
                    Session.instance.logout();
                  },
                ),
              ),
            ),
          ],
        ),
      );
    },
  );
}

class _Header extends StatelessWidget {
  const _Header({required this.name, required this.email});

  final String name;
  final String email;

  @override
  Widget build(BuildContext context) {
    final initials = name.split(' ').where((s) => s.isNotEmpty).take(2).map((s) => s[0].toUpperCase()).join();
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [Palette.green, Palette.greenDark],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.only(bottomRight: Radius.circular(28)),
      ),
      padding: EdgeInsets.fromLTRB(20, MediaQuery.paddingOf(context).top + 18, 20, 22),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Sur l'en-tête vert, le nom est posé sur une étiquette blanche : « WAKA » garde son vert.
          Container(
            padding: const EdgeInsets.fromLTRB(8, 6, 14, 6),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14)),
            child: const Row(
              mainAxisSize: MainAxisSize.min,
              children: [BrandMark(size: 30), SizedBox(width: 8), BrandName(size: 21)],
            ),
          ),
          const SizedBox(height: 20),
          Row(
            children: [
              CircleAvatar(
                radius: 24,
                backgroundColor: Colors.white,
                child: Text(
                  initials,
                  style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: Palette.greenDark),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(color: Colors.white, fontSize: 16.5, fontWeight: FontWeight.w800),
                    ),
                    Text(
                      email,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(color: Colors.white70, fontSize: 13),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Entry extends StatelessWidget {
  const _Entry({
    required this.icon,
    required this.label,
    required this.onTap,
    this.selected = false,
    this.badge = 0,
    this.color,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool selected;
  final int badge;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    final tint = color ?? (selected ? p.primary : p.text);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
      child: Material(
        color: selected ? p.primarySoft : Colors.transparent,
        borderRadius: BorderRadius.circular(14),
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: onTap,
          child: SizedBox(
            height: 50,
            child: Row(
              children: [
                const SizedBox(width: 14),
                Icon(icon, color: color ?? (selected ? p.primary : p.muted), size: 23),
                const SizedBox(width: 16),
                Expanded(
                  child: Text(
                    label,
                    style: TextStyle(
                      color: tint,
                      fontSize: 15.5,
                      fontWeight: selected ? FontWeight.w700 : FontWeight.w600,
                    ),
                  ),
                ),
                if (badge > 0) ...[
                  Badge(label: Text('$badge'), backgroundColor: Palette.red),
                  const SizedBox(width: 14),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Divider extends StatelessWidget {
  const _Divider();

  @override
  Widget build(BuildContext context) =>
      Divider(height: 18, indent: 26, endIndent: 26, color: Palette.of(context).border);
}
