import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

import 'app/router.dart';
import 'core/api.dart';
import 'core/error_reporter.dart';
import 'core/i18n.dart';
import 'core/location.dart';
import 'core/network.dart';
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

class _WakacmAppState extends State<WakacmApp> {
  /// L'ouverture animée se joue une fois par lancement, par-dessus la première page qui se prépare dessous.
  bool _intro = true;

  @override
  void initState() {
    super.initState();
    introPlaying.value = true;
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
