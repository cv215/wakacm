import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import '../ui/brand.dart';
import '../ui/language_picker.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

/// 01. Accueil / présentation : emblème, trois messages qui défilent, puis connexion ou création de compte.
class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key});

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final _pages = PageController();
  int _page = 0;
  Timer? _timer;

  static const _slides = [
    (Icons.navigation_rounded, 'mobile.slide1'),
    (Icons.alt_route_rounded, 'mobile.slide2'),
    (Icons.verified_user_rounded, 'mobile.slide3'),
  ];

  @override
  void initState() {
    super.initState();
    // Premier lancement : la langue se choisit avant tout le reste (connexion, inscription, autorisations).
    if (languageNeverChosen) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) showLanguagePicker(context);
      });
    }
    _timer = Timer.periodic(const Duration(seconds: 5), (_) {
      if (!_pages.hasClients) return;
      _pages.animateToPage(
        (_page + 1) % _slides.length,
        duration: const Duration(milliseconds: 450),
        curve: Curves.easeOutCubic,
      );
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _pages.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.paddingOf(context).bottom;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: Palette.greenDark,
        body: Stack(
          children: [
            const Positioned.fill(child: _Hero()),
            SafeArea(
              bottom: false,
              child: Column(
                children: [
                  const Padding(
                    padding: EdgeInsets.fromLTRB(16, 8, 16, 0),
                    child: Align(alignment: Alignment.centerRight, child: LanguageSwitch(onDark: true)),
                  ),
                  const Spacer(flex: 2),
                  const BrandLockup(markSize: 104, nameSize: 40, light: true),
                  const SizedBox(height: 14),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 40),
                    child: Text(
                      t('mobile.welcome'),
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 16,
                        fontWeight: FontWeight.w600,
                        height: 1.35,
                        shadows: [Shadow(color: Colors.black54, blurRadius: 8)],
                      ),
                    ),
                  ),
                  const Spacer(flex: 3),
                  SizedBox(
                    height: 120,
                    child: PageView.builder(
                      controller: _pages,
                      itemCount: _slides.length,
                      onPageChanged: (page) => setState(() => _page = page),
                      itemBuilder: (context, i) => Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 32),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(_slides[i].$1, color: Palette.yellow, size: 28),
                            const SizedBox(height: 10),
                            Text(
                              t(_slides[i].$2),
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 19,
                                fontWeight: FontWeight.w700,
                                height: 1.3,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      for (var i = 0; i < _slides.length; i++)
                        AnimatedContainer(
                          duration: const Duration(milliseconds: 250),
                          margin: const EdgeInsets.symmetric(horizontal: 4),
                          width: i == _page ? 22 : 8,
                          height: 8,
                          decoration: BoxDecoration(
                            color: i == _page ? Colors.white : Colors.white.withValues(alpha: .45),
                            borderRadius: BorderRadius.circular(4),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 26),
                  Padding(
                    padding: EdgeInsets.fromLTRB(24, 0, 24, 20 + bottom),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 460),
                      child: Column(
                        children: [
                          FilledButton(
                            style: FilledButton.styleFrom(
                              backgroundColor: Palette.green,
                              foregroundColor: Colors.white,
                            ),
                            onPressed: () => context.push('/connexion'),
                            child: Text(t('auth.login')),
                          ),
                          const SizedBox(height: 12),
                          OutlinedButton(
                            style: OutlinedButton.styleFrom(
                              backgroundColor: Colors.white,
                              foregroundColor: Palette.greenDark,
                              side: BorderSide.none,
                            ),
                            onPressed: () => context.push('/inscription'),
                            child: Text(t('auth.createAccount')),
                          ),
                          const SizedBox(height: 14),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              const Icon(Icons.verified_outlined, color: Colors.white70, size: 17),
                              const SizedBox(width: 6),
                              Flexible(
                                child: Text(
                                  t('home.free'),
                                  style: const TextStyle(color: Colors.white70, fontSize: 13.5),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Fond de l'accueil : photo de Yaoundé (assets/images/accueil.jpg) qui s'approche lentement, voilée de vert
/// pour que le logo et les boutons restent lisibles. Sans la photo, le fond dessiné prend le relais.
class _Hero extends StatefulWidget {
  const _Hero();

  @override
  State<_Hero> createState() => _HeroState();
}

class _HeroState extends State<_Hero> with SingleTickerProviderStateMixin {
  late final AnimationController _zoom = AnimationController(vsync: this, duration: const Duration(seconds: 24))
    ..repeat(reverse: true);

  @override
  void dispose() {
    _zoom.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.expand,
    children: [
      ScaleTransition(
        scale: Tween(begin: 1.0, end: 1.12).animate(CurvedAnimation(parent: _zoom, curve: Curves.easeInOut)),
        child: Image.asset(
          'assets/images/accueil.jpg',
          fit: BoxFit.cover,
          alignment: const Alignment(0.1, 0),
          errorBuilder: (_, _, _) => const _PaintedHero(),
        ),
      ),
      const DecoratedBox(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [Color(0xCC0B3A1A), Color(0x330E4D22), Color(0x660E4D22), Color(0xF20B3A1A)],
            stops: [0, .32, .55, .82],
          ),
        ),
      ),
    ],
  );
}

/// Fond illustré : ciel vert, quartiers et routes dessinés, collines au premier plan.
class _PaintedHero extends StatelessWidget {
  const _PaintedHero();

  @override
  Widget build(BuildContext context) => const DecoratedBox(
    decoration: BoxDecoration(
      gradient: LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [Color(0xFF0E4D22), Color(0xFF1E8E3E), Color(0xFF0B3A1A)],
        stops: [0, .55, 1],
      ),
    ),
    child: CustomPaint(painter: _HeroPainter()),
  );
}

class _HeroPainter extends CustomPainter {
  const _HeroPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final random = math.Random(7);
    // Îlots de maisons.
    final block = Paint()..color = Colors.white.withValues(alpha: .05);
    for (var i = 0; i < 70; i++) {
      final x = random.nextDouble() * w;
      final y = random.nextDouble() * h * .7;
      canvas.save();
      canvas.translate(x, y);
      canvas.rotate(-.5);
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromLTWH(0, 0, 12 + random.nextDouble() * 16, 9 + random.nextDouble() * 10),
          const Radius.circular(2),
        ),
        block,
      );
      canvas.restore();
    }
    // Routes.
    final road = Paint()
      ..color = Colors.white.withValues(alpha: .12)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3;
    canvas.drawPath(
      Path()
        ..moveTo(-20, h * .18)
        ..quadraticBezierTo(w * .5, h * .3, w + 20, h * .12),
      road,
    );
    canvas.drawPath(
      Path()
        ..moveTo(w * .15, -10)
        ..quadraticBezierTo(w * .3, h * .35, w * .1, h * .7),
      road,
    );
    canvas.drawPath(
      Path()
        ..moveTo(w * .8, -10)
        ..quadraticBezierTo(w * .65, h * .3, w + 20, h * .55),
      road,
    );
    // Fleuve.
    canvas.drawPath(
      Path()
        ..moveTo(-20, h * .42)
        ..cubicTo(w * .3, h * .36, w * .5, h * .56, w + 20, h * .44),
      Paint()
        ..color = const Color(0xFF2F7FA0).withValues(alpha: .25)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 22,
    );
    // Itinéraire en pointillés jaunes.
    final route = Path()
      ..moveTo(w * .2, h * .62)
      ..quadraticBezierTo(w * .45, h * .5, w * .78, h * .58);
    final dash = Paint()
      ..color = Palette.yellow.withValues(alpha: .55)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3
      ..strokeCap = StrokeCap.round;
    for (final metric in route.computeMetrics()) {
      for (double d = 0; d < metric.length; d += 14) {
        canvas.drawPath(metric.extractPath(d, d + 7), dash);
      }
    }
    // Collines.
    canvas.drawPath(
      Path()
        ..moveTo(0, h)
        ..lineTo(0, h * .78)
        ..quadraticBezierTo(w * .3, h * .68, w * .6, h * .76)
        ..quadraticBezierTo(w * .85, h * .82, w, h * .74)
        ..lineTo(w, h)
        ..close(),
      Paint()..color = const Color(0xFF0B3A1A).withValues(alpha: .6),
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
