import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import '../ui/brand.dart';
import '../ui/theme.dart';

/// Ouverture de l'application, comme un court film : trois vues du Cameroun défilent en plein écran (le Palais de
/// l'Unité à Yaoundé, la côte atlantique, La Nouvelle Liberté à Douala), chacune avec un lent travelling et sa
/// légende. Le drapeau se déploie ensuite bande par bande et flotte, l'étoile se pose, puis le logo et le nom
/// apparaissent dans une pluie de confettis aux couleurs du pays.
/// Un appui passe l'animation ; elle est raccourcie si le téléphone demande moins d'animations.
/// L'ancienne ouverture (la marche guidée) est gardée dans intro_walk_screen.dart.
class IntroScreen extends StatefulWidget {
  const IntroScreen({super.key, required this.onDone, this.preview});

  final VoidCallback onDone;

  /// Pour les tests : fige l'animation à cet instant (0 à 1) au lieu de la jouer.
  @visibleForTesting
  final double? preview;

  @override
  State<IntroScreen> createState() => _IntroScreenState();
}

/// Une vue du diaporama : photo, travelling (cadrage et zoom de départ et d'arrivée), légende et moment à l'écran.
class _Slide {
  const _Slide({
    required this.asset,
    required this.from,
    required this.to,
    required this.zoomFrom,
    required this.zoomTo,
    required this.city,
    required this.title,
    required this.accent,
    required this.start,
    required this.end,
  });

  final String asset;
  final Alignment from;
  final Alignment to;
  final double zoomFrom;
  final double zoomTo;
  final String city;
  final String title;
  final Color accent;
  final double start;
  final double end;
}

class _IntroScreenState extends State<IntroScreen> with SingleTickerProviderStateMixin {
  static const _length = Duration(milliseconds: 6500);

  static const _slides = [
    _Slide(
      asset: 'assets/images/intro-palais.jpg',
      from: Alignment(-.55, 0),
      to: Alignment(.35, 0),
      zoomFrom: 1.04,
      zoomTo: 1.14,
      city: 'mobile.intro.palaceCity',
      title: 'mobile.intro.palace',
      accent: _FlagPainter.green,
      start: 0,
      end: .26,
    ),
    _Slide(
      asset: 'assets/images/intro-cote.jpg',
      from: Alignment(.75, 0),
      to: Alignment(-.05, 0),
      zoomFrom: 1.16,
      zoomTo: 1.04,
      city: 'mobile.intro.coastCity',
      title: 'mobile.intro.coast',
      accent: _FlagPainter.red,
      start: .22,
      end: .46,
    ),
    _Slide(
      asset: 'assets/images/intro-douala.jpg',
      from: Alignment(-.06, -.2),
      to: Alignment(-.06, -.35),
      zoomFrom: 1.0,
      zoomTo: 1.22,
      city: 'mobile.intro.statueCity',
      title: 'mobile.intro.statue',
      accent: _FlagPainter.yellow,
      start: .42,
      end: .66,
    ),
  ];

  late final AnimationController _clock = AnimationController(vsync: this, duration: _length);
  bool _leaving = false;
  bool _started = false;
  bool _running = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (widget.preview != null) {
      _clock.value = widget.preview!;
      _running = true;
    } else if (MediaQuery.of(context).disableAnimations) {
      // Moins d'animations demandées : on montre seulement le drapeau et le logo, brièvement.
      _clock.value = .92;
      _running = true;
      Future<void>.delayed(const Duration(milliseconds: 900), _leave);
    } else {
      _start();
    }
  }

  /// Charge les photos (pas de vue vide au premier passage), attend que la première image soit vraiment à l'écran
  /// (l'écran de démarrage d'Android a disparu), puis lance le film.
  Future<void> _start() async {
    try {
      await Future.wait([for (final s in _slides) precacheImage(AssetImage(s.asset), context)]);
    } catch (_) {
      // Une photo illisible ne doit pas bloquer l'ouverture : le fond sombre la remplace.
    }
    await WidgetsBinding.instance.waitUntilFirstFrameRasterized;
    await Future<void>.delayed(const Duration(milliseconds: 300));
    if (!mounted || _leaving) return;
    setState(() => _running = true);
    _clock.forward().whenComplete(_leave);
  }

  @override
  void dispose() {
    _clock.dispose();
    super.dispose();
  }

  void _leave() {
    if (_leaving || !mounted) return;
    _leaving = true;
    widget.onDone();
  }

  /// Valeur de 0 à 1 entre deux instants de l'animation (en fraction de sa durée).
  static double _span(double t, double from, double to, [Curve curve = Curves.linear]) =>
      curve.transform(((t - from) / (to - from)).clamp(0.0, 1.0));

  @override
  Widget build(BuildContext context) => GestureDetector(
    behavior: HitTestBehavior.opaque,
    onTap: _leave,
    child: AnimatedBuilder(
      animation: _clock,
      builder: (context, _) {
        // Pendant le chargement des photos, on prolonge l'écran de démarrage : logo seul sur fond vert sombre.
        if (!_running) {
          return const Material(
            color: Color(0xFF06200F),
            child: Center(child: BrandMark(size: 96)),
          );
        }
        final now = _clock.value;
        final seconds = now * _length.inMilliseconds / 1000;
        final dim = _span(now, .72, .80, Curves.easeOut);
        final logo = _span(now, .73, .86, Curves.elasticOut);
        final logoFade = _span(now, .73, .78);
        final name = _span(now, .77, .92);
        final tagline = _span(now, .86, .94, Curves.easeOut);
        final out = _span(now, .96, 1, Curves.easeIn);
        final top = MediaQuery.paddingOf(context).top;
        return Opacity(
          opacity: 1 - out,
          child: Material(
            color: const Color(0xFF06200F),
            child: Stack(
              fit: StackFit.expand,
              children: [
                for (final slide in _slides) _photo(slide, now),
                CustomPaint(
                  painter: _FlagPainter(
                    seconds: seconds,
                    bands: [for (var i = 0; i < 3; i++) _span(now, .60 + i * .03, .67 + i * .03, Curves.easeOutCubic)],
                    star: _span(now, .67, .77),
                    starFade: 1 - logoFade,
                    dim: dim,
                    confetti: _span(now, .76, 1),
                  ),
                ),
                // Léger voile en haut pour que les barres restent lisibles sur un ciel clair.
                Positioned(
                  top: 0,
                  left: 0,
                  right: 0,
                  height: top + 90,
                  child: IgnorePointer(
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [
                            Colors.black.withValues(alpha: .38 * (1 - _span(now, .62, .68))),
                            Colors.transparent,
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
                // Barres de progression façon « story », en haut.
                Positioned(
                  top: top + 12,
                  left: 16,
                  right: 16,
                  child: Opacity(
                    opacity: 1 - _span(now, .62, .68),
                    child: Row(
                      children: [
                        for (var i = 0; i < _slides.length; i++) ...[
                          if (i > 0) const SizedBox(width: 6),
                          Expanded(
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(2),
                              child: LinearProgressIndicator(
                                value: _span(now, _slides[i].start, _slides[i].end - .04),
                                minHeight: 3,
                                color: Colors.white,
                                backgroundColor: Colors.white.withValues(alpha: .28),
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
                for (final slide in _slides) _caption(slide, now),
                Align(
                  alignment: const Alignment(0, -.22),
                  child: Opacity(
                    opacity: logoFade,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Transform.translate(
                          offset: Offset(0, -220 * (1 - logo)),
                          child: Transform.scale(
                            scale: .6 + .4 * logo,
                            child: Container(
                              padding: const EdgeInsets.all(18),
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: Colors.white.withValues(alpha: .08),
                                boxShadow: [
                                  BoxShadow(
                                    color: Palette.yellow.withValues(alpha: .25 * logoFade),
                                    blurRadius: 60,
                                    spreadRadius: 6,
                                  ),
                                ],
                              ),
                              child: const BrandMark(size: 112),
                            ),
                          ),
                        ),
                        const SizedBox(height: 18),
                        _Letters(progress: name),
                        const SizedBox(height: 10),
                        Opacity(
                          opacity: tagline,
                          child: Transform.translate(
                            offset: Offset(0, 12 * (1 - tagline)),
                            child: Text(
                              t('mobile.tagline').toUpperCase(),
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 15,
                                fontWeight: FontWeight.w700,
                                letterSpacing: 4,
                                shadows: [Shadow(color: Colors.black54, blurRadius: 8)],
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    ),
  );

  /// Photo plein écran : fondu d'entrée et de sortie, lent travelling et zoom (effet « Ken Burns »).
  Widget _photo(_Slide slide, double now) {
    final fadeIn = slide.start == 0 ? 1.0 : _span(now, slide.start, slide.start + .05);
    // La dernière vue ne s'efface pas : elle reste sous le drapeau qui se déploie.
    final fadeOut = slide == _slides.last ? 0.0 : _span(now, slide.end - .05, slide.end);
    final opacity = fadeIn * (1 - fadeOut);
    if (now < slide.start || opacity <= 0) return const SizedBox.shrink();
    final move = _span(now, slide.start, slide.end + .06, Curves.easeInOutSine);
    return Opacity(
      opacity: opacity,
      child: ClipRect(
        child: Transform.scale(
          scale: slide.zoomFrom + (slide.zoomTo - slide.zoomFrom) * move,
          child: Image.asset(
            slide.asset,
            fit: BoxFit.cover,
            alignment: Alignment.lerp(slide.from, slide.to, move)!,
            filterQuality: FilterQuality.medium,
            gaplessPlayback: true,
            errorBuilder: (_, _, _) => const SizedBox.shrink(),
          ),
        ),
      ),
    );
  }

  /// Légende en bas à gauche : trait de couleur, ville, nom du lieu. Elle glisse en entrant et en sortant.
  Widget _caption(_Slide slide, double now) {
    final enter = _span(now, slide.start + .03, slide.start + .09, Curves.easeOutCubic);
    final leave = _span(now, slide.end - .07, slide.end - .03, Curves.easeInCubic);
    final shown = enter * (1 - leave);
    if (shown <= 0) return const SizedBox.shrink();
    return Positioned(
      left: 0,
      right: 0,
      bottom: 0,
      child: IgnorePointer(
        child: Container(
          padding: EdgeInsets.fromLTRB(24, 90, 24, 56 + MediaQuery.paddingOf(context).bottom),
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [
                Colors.transparent,
                Colors.black.withValues(alpha: .62 * shown),
              ],
            ),
          ),
          child: Opacity(
            opacity: shown,
            child: Transform.translate(
              offset: Offset(-40 * (1 - enter) + 40 * leave, 0),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 4,
                    height: 52 * enter,
                    margin: const EdgeInsets.only(top: 2, right: 12),
                    decoration: BoxDecoration(color: slide.accent, borderRadius: BorderRadius.circular(2)),
                  ),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          t(slide.city).toUpperCase(),
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: .85),
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 3,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          t(slide.title),
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 30,
                            fontWeight: FontWeight.w800,
                            height: 1.1,
                            shadows: [Shadow(color: Colors.black54, blurRadius: 12)],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// « WAKACM » lettre par lettre : chacune monte et s'éclaire à son tour.
class _Letters extends StatelessWidget {
  const _Letters({required this.progress});

  final double progress;

  static const _green = Color(0xFF34C85A);
  static const _letters = [
    ('W', _green),
    ('A', _green),
    ('K', _green),
    ('A', _green),
    ('C', Palette.red),
    ('M', Palette.yellow),
  ];

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      for (var i = 0; i < _letters.length; i++)
        Builder(
          builder: (context) {
            final local = Curves.easeOutBack.transform(((progress * 1.6) - i * .12).clamp(0.0, 1.0));
            return Opacity(
              opacity: local.clamp(0.0, 1.0),
              child: Transform.translate(
                offset: Offset(0, 26 * (1 - local)),
                child: Text(
                  _letters[i].$1,
                  style: TextStyle(
                    color: _letters[i].$2,
                    fontSize: 54,
                    fontWeight: FontWeight.w900,
                    letterSpacing: -1,
                    height: 1,
                    shadows: const [Shadow(color: Colors.black54, blurRadius: 14)],
                  ),
                ),
              ),
            );
          },
        ),
    ],
  );
}

/// Drapeau du Cameroun en plein écran. [bands] déploie chaque bande (vert depuis le haut, rouge depuis le bas, jaune
/// depuis le haut), [star] fait tourner l'étoile jusqu'à sa place, [dim] assombrit le drapeau derrière le logo et
/// [confetti] fait tomber les confettis. Le tissu ondule comme au vent, avec ses plis éclairés et ombrés.
class _FlagPainter extends CustomPainter {
  _FlagPainter({
    required this.seconds,
    required this.bands,
    required this.star,
    required this.starFade,
    required this.dim,
    required this.confetti,
  });

  final double seconds;
  final List<double> bands;
  final double star;
  final double starFade;
  final double dim;
  final double confetti;

  static const green = Color(0xFF007A5E);
  static const red = Color(0xFFCE1126);
  static const yellow = Color(0xFFFCD116);
  static const _colors = [green, red, yellow];

  /// Ondulation verticale du tissu à l'abscisse [x] (la hampe, à gauche, ne bouge presque pas).
  double _wave(double x, double w, double amp) =>
      math.sin(x / w * math.pi * 2.2 - seconds * 4.2) * amp * (.25 + .75 * x / w);

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    final amp = h * .018;
    if (bands.any((b) => b > 0)) {
      const strips = 60;
      final strip = w / strips;
      for (var i = 0; i < strips; i++) {
        final x = i * strip;
        final band = (x + strip / 2) * 3 ~/ w;
        final grow = bands[band.clamp(0, 2)];
        if (grow <= 0) continue;
        final dy = _wave(x + strip / 2, w, amp);
        final full = h + amp * 4;
        final length = full * grow;
        // Bande du milieu depuis le bas, les autres depuis le haut.
        final top = band == 1 ? h + amp * 2 - length : -amp * 2;
        final rect = Rect.fromLTWH(x, top + dy, strip + 1, length);
        canvas.drawRect(rect, Paint()..color = _colors[band.clamp(0, 2)]);
        // Plis : lumière sur les crêtes, ombre dans les creux.
        final slope = math.cos((x + strip / 2) / w * math.pi * 2.2 - seconds * 4.2);
        canvas.drawRect(
          rect,
          Paint()..color = (slope > 0 ? Colors.white : Colors.black).withValues(alpha: slope.abs() * .13),
        );
      }
      if (star > 0) _star(canvas, size, amp);
    }
    if (dim > 0) {
      canvas.drawRect(
        Offset.zero & size,
        Paint()
          ..shader = RadialGradient(
            center: const Alignment(0, -.22),
            radius: 1.0,
            colors: [
              const Color(0xFF041A0C).withValues(alpha: .82 * dim),
              const Color(0xFF041A0C).withValues(alpha: .62 * dim),
              const Color(0xFF041A0C).withValues(alpha: .35 * dim),
            ],
            stops: const [0, .5, 1],
          ).createShader(Offset.zero & size),
      );
    }
    _confetti(canvas, size);
  }

  /// Étoile jaune à cinq branches, au centre de la bande rouge : elle arrive en tournant et rebondit à sa place.
  void _star(Canvas canvas, Size size, double amp) {
    final w = size.width, h = size.height;
    final scale = Curves.elasticOut.transform(star);
    final center = Offset(w / 2, h / 2 + _wave(w / 2, w, amp));
    final outer = w * .12, inner = outer * .382;
    final path = Path();
    for (var i = 0; i < 10; i++) {
      final r = i.isEven ? outer : inner;
      final a = -math.pi / 2 + i * math.pi / 5;
      final p = Offset(math.cos(a) * r, math.sin(a) * r);
      i == 0 ? path.moveTo(p.dx, p.dy) : path.lineTo(p.dx, p.dy);
    }
    path.close();
    canvas.save();
    canvas.translate(center.dx, center.dy);
    canvas.rotate((1 - Curves.easeOutCubic.transform(star)) * math.pi * 1.2);
    canvas.scale(scale);
    canvas.drawCircle(
      Offset.zero,
      outer * 1.8,
      Paint()
        ..shader = RadialGradient(
          colors: [
            yellow.withValues(alpha: .35 * starFade),
            yellow.withValues(alpha: 0),
          ],
        ).createShader(Rect.fromCircle(center: Offset.zero, radius: outer * 1.8)),
    );
    canvas.drawPath(path, Paint()..color = yellow.withValues(alpha: starFade.clamp(0.0, 1.0)));
    canvas.restore();
  }

  /// Confettis vert, rouge, jaune et blancs qui tombent en tournoyant au moment où le nom apparaît.
  void _confetti(Canvas canvas, Size size) {
    if (confetti <= 0) return;
    final random = math.Random(20);
    const colors = [Color(0xFF34C85A), red, yellow, Colors.white];
    for (var i = 0; i < 70; i++) {
      final x0 = random.nextDouble() * size.width;
      final delay = random.nextDouble() * .35;
      final speed = .7 + random.nextDouble() * .6;
      final local = ((confetti - delay) / (1 - delay)).clamp(0.0, 1.0);
      if (local <= 0) continue;
      final y = -20 + local * speed * size.height * 1.1;
      final x = x0 + math.sin(local * 8 + i) * 18;
      final turn = local * 10 + i;
      canvas.save();
      canvas.translate(x, y);
      canvas.rotate(turn);
      canvas.drawRect(
        Rect.fromCenter(center: Offset.zero, width: 7, height: 3.5 + 3 * math.cos(turn * 1.7).abs()),
        Paint()..color = colors[i % colors.length].withValues(alpha: (1 - local * .4)),
      );
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(_FlagPainter old) => true;
}
