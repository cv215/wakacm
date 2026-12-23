import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import '../core/models.dart';
import '../core/session.dart';
import '../navigation/navigation_screen.dart';
import '../planner/planner_screen.dart';
import '../screens/contributions_screen.dart';
import '../screens/location_proof_screen.dart';
import '../screens/favorites_screen.dart';
import '../screens/history_screen.dart';
import '../screens/nearby_screen.dart';
import '../screens/notifications_screen.dart';
import '../screens/offline_screen.dart';
import '../screens/profile_screen.dart';
import '../screens/reports_screen.dart';
import 'app_drawer.dart';

/// Onglets du bas de la maquette (B4) : Accueil (planificateur), Explorer (lieux utiles), Favoris, Profil.
/// Un onglet lié à une fonctionnalité désactivée disparaît, comme l'entrée de menu du site.
class _Tab {
  const _Tab(this.path, this.label, this.icon, this.selectedIcon, [this.feature]);
  final String path;
  final String label;
  final IconData icon;
  final IconData selectedIcon;
  final String? feature;
}

const _tabs = [
  _Tab('/planificateur', 'mobile.home', Icons.map_outlined, Icons.map_rounded),
  _Tab('/a-proximite', 'mobile.explore', Icons.explore_outlined, Icons.explore_rounded, 'NEARBY'),
  _Tab('/favoris', 'nav.favorites', Icons.favorite_border_rounded, Icons.favorite_rounded, 'FAVORITES'),
  _Tab('/profil', 'mobile.profile', Icons.person_outline_rounded, Icons.person_rounded),
];

class AppShell extends StatelessWidget {
  const AppShell({super.key, required this.location, required this.child});

  final String location;
  final Widget child;

  static final _scaffold = GlobalKey<ScaffoldState>();

  /// Ouvre le menu latéral (bouton « trois traits » de l'accueil).
  static void openMenu() {
    if (Features.instance.enabled('NOTIFICATIONS')) NotificationStore.instance.refresh();
    _scaffold.currentState?.openDrawer();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([Features.instance, I18n.instance]),
    builder: (context, _) {
      final tabs = _tabs.where((tab) => tab.feature == null || Features.instance.enabled(tab.feature!)).toList();
      final index = tabs.indexWhere((tab) => location.startsWith(tab.path));
      return Scaffold(
        key: _scaffold,
        drawer: AppDrawer(location: location),
        // Le glissement depuis le bord resterait en conflit avec la carte : le menu s'ouvre par son bouton.
        drawerEnableOpenDragGesture: false,
        body: child,
        bottomNavigationBar: NavigationBar(
          selectedIndex: index < 0 ? 0 : index,
          onDestinationSelected: (i) => context.go(tabs[i].path),
          destinations: [
            for (final tab in tabs)
              NavigationDestination(icon: Icon(tab.icon), selectedIcon: Icon(tab.selectedIcon), label: t(tab.label)),
          ],
        ),
      );
    },
  );
}

/// Écrans de l'application une fois connecté. Les onglets restent visibles ; les autres écrans s'ouvrent par-dessus.
List<RouteBase> appRoutes() => [
  // Le guidage occupe tout l'écran, sans les onglets.
  GoRoute(
    path: '/guidage',
    builder: (_, state) => NavigationScreen(route: state.extra as RouteInfo?),
  ),
  GoRoute(path: '/historique', builder: (_, _) => const HistoryScreen()),
  GoRoute(path: '/signalements', builder: (_, _) => const ReportsScreen()),
  GoRoute(path: '/contributions', builder: (_, _) => const ContributionsScreen()),
  GoRoute(path: '/prouver-ma-position', builder: (_, _) => const LocationProofScreen()),
  GoRoute(path: '/notifications', builder: (_, _) => const NotificationsScreen()),
  GoRoute(path: '/hors-connexion', builder: (_, _) => const OfflineScreen()),
  ShellRoute(
    builder: (context, state, child) => AppShell(location: state.uri.path, child: child),
    routes: [
      GoRoute(
        path: '/planificateur',
        pageBuilder: (_, _) => const NoTransitionPage(child: PlannerScreen()),
      ),
      GoRoute(
        path: '/a-proximite',
        pageBuilder: (_, state) {
          final category = state.uri.queryParameters['categorie'];
          return NoTransitionPage(
            child: NearbyScreen(key: ValueKey(category), category: category),
          );
        },
      ),
      GoRoute(
        path: '/favoris',
        pageBuilder: (_, _) => const NoTransitionPage(child: FavoritesScreen()),
      ),
      GoRoute(
        path: '/profil',
        pageBuilder: (_, _) => const NoTransitionPage(child: ProfileScreen()),
      ),
    ],
  ),
];
