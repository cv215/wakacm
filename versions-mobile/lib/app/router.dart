import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/session.dart';
import '../screens/auth/change_password_screen.dart';
import '../screens/auth/forgot_password_screen.dart';
import '../screens/auth/login_screen.dart';
import '../screens/auth/register_screen.dart';
import '../screens/onboarding_screen.dart';
import '../screens/privacy_screen.dart';
import 'shell.dart';

/// Pages réservées à une fonctionnalité active (`featureEnabled` du site).
const _featureOf = {
  '/historique': 'HISTORY',
  '/favoris': 'FAVORITES',
  '/a-proximite': 'NEARBY',
  '/signalements': 'REPORTS',
  '/contributions': 'CONTRIBUTIONS',
  '/notifications': 'NOTIFICATIONS',
  '/hors-connexion': 'OFFLINE_MAPS',
  '/prouver-ma-position': 'LOCATION_PROOF',
};

const _guestOnly = ['/connexion', '/inscription'];
const _public = ['/', '/connexion', '/inscription', '/mot-de-passe-oublie', '/confidentialite'];

/// Gardes du site (`core/guards.ts`), appliquées à chaque changement d'écran et à chaque changement de session.
/// Elles évitent d'afficher une page inutile ; la sécurité réelle reste celle du serveur.
String? guard(GoRouterState state) {
  final user = Session.instance.user;
  final path = state.uri.path;
  if (user == null) {
    if (_public.contains(path)) return null;
    return Uri(path: '/connexion', queryParameters: {'retour': state.uri.toString()}).toString();
  }
  // Une personne déjà connectée qui ouvre l'application arrive sur le planificateur.
  if (path == '/' || _guestOnly.contains(path)) {
    return user.mustChangePassword ? '/nouveau-mot-de-passe' : '/planificateur';
  }
  if (user.mustChangePassword && path != '/nouveau-mot-de-passe' && path != '/mot-de-passe-oublie') {
    return '/nouveau-mot-de-passe';
  }
  final feature = _featureOf.entries.where((e) => path.startsWith(e.key)).map((e) => e.value).firstOrNull;
  if (feature != null && !Features.instance.enabled(feature)) return '/planificateur';
  return null;
}

/// Navigateur principal : les écrans posés par-dessus tout (explication avant la demande de position) s'y ouvrent.
final rootNavigator = GlobalKey<NavigatorState>();

GoRouter buildRouter() => GoRouter(
  navigatorKey: rootNavigator,
  initialLocation: '/',
  refreshListenable: Listenable.merge([Session.instance, Features.instance]),
  redirect: (context, state) => guard(state),
  routes: [
    GoRoute(path: '/', builder: (_, _) => const OnboardingScreen()),
    GoRoute(
      path: '/connexion',
      builder: (_, state) => LoginScreen(retour: state.uri.queryParameters['retour'], email: state.extra as String?),
    ),
    GoRoute(path: '/inscription', builder: (_, _) => const RegisterScreen()),
    GoRoute(
      path: '/mot-de-passe-oublie',
      builder: (_, state) => ForgotPasswordScreen(email: state.extra as String?),
    ),
    GoRoute(path: '/nouveau-mot-de-passe', builder: (_, _) => const ChangePasswordScreen()),
    GoRoute(path: '/confidentialite', builder: (_, _) => const PrivacyScreen()),
    ...appRoutes(),
  ],
);
