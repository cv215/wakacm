import 'dart:async';

import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

import 'announcements/announcement_popup.dart';
import 'app/router.dart';
import 'core/api.dart';
import 'core/error_reporter.dart';
import 'core/i18n.dart';
import 'core/location.dart';
import 'core/network.dart';
import 'core/place_categories.dart';
import 'core/session.dart';
import 'core/storage.dart';
import 'navigation/navigation_service.dart';
import 'navigation/trip_sync.dart';
import 'planner/planner_store.dart';
import 'screens/intro_screen.dart';
import 'ui/location_primer.dart';
import 'ui/popup.dart';
import 'ui/theme.dart';
import 'ui/widgets.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Pannes envoyées au superadmin (e-mail et page « Pannes ») dès le démarrage.
  ErrorReporter.instance.install();
  await Storage.init();
  await Future.wait([
    I18n.instance.init(),
    Api.instance.init(),
    Network.instance.init(),
    initializeDateFormatting('fr'),
    initializeDateFormatting('en'),
  ]);
  ThemeController.instance.init();
  Features.instance.init();
  PlaceCategories.instance.init();
  await Session.instance.restore();
  // Inscrivent leurs réactions (langue, déconnexion, retour du réseau) dès le démarrage.
  PlannerStore.instance;
  NavigationService.instance;
  TripSync.instance.start();
  locationPrimer = () async {
    final context = rootNavigator.currentContext;
    return context == null || await showLocationPrimer(context);
  };
  final router = buildRouter();
  router.routerDelegate.addListener(() {
    ErrorReporter.instance.screen = router.routerDelegate.currentConfiguration.uri.path;
  });
  runApp(WakacmApp(router: router));
}

class WakacmApp extends StatefulWidget {
  const WakacmApp({super.key, required this.router});

  final GoRouter router;

  @override
  State<WakacmApp> createState() => _WakacmAppState();
}

class _WakacmAppState extends State<WakacmApp> with WidgetsBindingObserver {
  /// L'ouverture animée se joue une fois par lancement, par-dessus la première page qui se prépare dessous.
  bool _intro = true;
  Timer? _timer;
  int? _userId;

  @override
  void initState() {
    super.initState();
    introPlaying.value = true;
    WidgetsBinding.instance.addObserver(this);
    // Une fonctionnalité activée ou coupée par l'administration prend effet en une minute, ou au retour dans l'app.
    _timer = Timer.periodic(const Duration(minutes: 1), (_) => _refresh(force: false));
    Session.instance.addListener(_onSession);
    unawaited(PlaceCategories.instance.load());
  }

  @override
  void dispose() {
    _timer?.cancel();
    Session.instance.removeListener(_onSession);
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _refresh(force: true);
  }

  Future<void> _refresh({required bool force}) async {
    if (!Session.instance.signedIn || WidgetsBinding.instance.lifecycleState != AppLifecycleState.resumed) return;
    await Features.instance.load();
    _announce(force: force);
  }

  /// Nouveau compte ouvert : ses annonces sont vérifiées tout de suite.
  void _onSession() {
    final id = Session.instance.user?.id;
    if (id == _userId) return;
    _userId = id;
    if (id != null && !_intro) _announce(force: true);
  }

  /// Annonces de nouvelles fonctionnalités, jamais pendant le guidage ni avant la fin de l'animation d'ouverture.
  void _announce({bool force = false}) {
    final user = Session.instance.user;
    final context = rootNavigator.currentContext;
    if (user == null || user.mustChangePassword || _intro || context == null) return;
    if (widget.router.routerDelegate.currentConfiguration.uri.path.startsWith('/guidage')) return;
    unawaited(showPendingAnnouncements(context, force: force));
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([I18n.instance, ThemeController.instance]),
    builder: (context, _) {
      final dark = ThemeController.instance.dark;
      return AnnotatedRegion<SystemUiOverlayStyle>(
        value: dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
        child: MaterialApp.router(
          title: 'MyWakaCM',
          debugShowCheckedModeBanner: false,
          scaffoldMessengerKey: Toasts.messenger,
          routerConfig: widget.router,
          builder: (context, child) => Stack(
            children: [
              ?child,
              if (_intro)
                IntroScreen(
                  onDone: () {
                    setState(() => _intro = false);
                    introPlaying.value = false;
                    _userId = Session.instance.user?.id;
                    _announce();
                  },
                ),
            ],
          ),
          theme: buildTheme(Brightness.light),
          darkTheme: buildTheme(Brightness.dark),
          themeMode: dark ? ThemeMode.dark : ThemeMode.light,
          locale: Locale(I18n.instance.lang),
          supportedLocales: const [Locale('fr'), Locale('en')],
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
        ),
      );
    },
  );
}
