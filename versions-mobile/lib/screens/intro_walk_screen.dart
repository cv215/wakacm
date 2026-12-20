import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import '../ui/brand.dart';
import '../ui/theme.dart';

/// Ancienne ouverture (la marche guidée), gardée pour l'instant ; elle n'est plus utilisée.
/// Ouverture de l'application : le soir, en ville, une personne marche les yeux sur son téléphone ; WAKACM trace
/// devant elle l'itinéraire jusqu'à l'épingle d'arrivée. Elle l'atteint, puis le logo se pose et le nom apparaît dans
/// une pluie de confettis aux couleurs du Cameroun. Tout est dessiné : net sur tous les écrans, sans vidéo.
/// Un appui passe l'animation ; elle est raccourcie si le téléphone demande moins d'animations.
class WalkIntroScreen extends StatefulWidget {
  const WalkIntroScreen({super.key, required this.onDone});

  final VoidCallback onDone;

  @override
  State<WalkIntroScreen> createState() => _WalkIntroScreenState();
}

class _WalkIntroScreenState extends State<WalkIntroScreen> with SingleTickerProviderStateMixin {
  static const _length = Duration(milliseconds: 4600);

  late final AnimationController _clock = AnimationController(vsync: this, duration: _length);
  bool _leaving = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_clock.isAnimating || _clock.isCompleted) return;
    if (MediaQuery.of(context).disableAnimations) {
      // Moins d'animations demandées : on montre seulement le logo, brièvement.
      _clock.value = 0.62;
      Future<void>.delayed(const Duration(milliseconds: 900), _leave);
    } else {
      _start();
    }
  }

  /// Attend que la première image soit vraiment à l'écran (l'écran de démarrage d'Android a disparu) et laisse
  /// l'application finir de s'installer : sinon la marche se jouerait, invisible, derrière ce premier écran.
  Future<void> _start() async {
    await WidgetsBinding.instance.waitUntilFirstFrameRasterized;
    await Future<void>.delayed(const Duration(milliseconds: 350));
    if (!mounted || _leaving) return;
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
  double _span(double t, double from, double to, [Curve curve = Curves.linear]) =>
      curve.transform(((t - from) / (to - from)).clamp(0.0, 1.0));

  @override
  Widget build(BuildContext context) => GestureDetector(
    behavior: HitTestBehavior.opaque,
    onTap: _leave,
    child: AnimatedBuilder(
      animation: _clock,
      builder: (context, _) {
        final now = _clock.value;
        final seconds = now * _length.inMilliseconds / 1000;
        final logo = _span(now, .50, .66, Curves.elasticOut);
        final logoFade = _span(now, .50, .56);
        final name = _span(now, .60, .80);
        final tagline = _span(now, .74, .86, Curves.easeOut);
        final out = _span(now, .92, 1, Curves.easeIn);
        return Opacity(
          opacity: 1 - out,
          child: Material(
            color: const Color(0xFF06200F),
            child: Stack(
              fit: StackFit.expand,
              children: [
                CustomPaint(
                  painter: _WalkPainter(
                    seconds: seconds,
                    walk: _span(now, 0, .56, Curves.easeInOutSine),
                    // La scène s'efface derrière le logo, sans disparaître tout à fait.
                    scene: 1 - _span(now, .50, .64) * .75,
                    confetti: _span(now, .58, 1),
                  ),
                ),
                // Voile sombre qui met le logo en valeur quand la scène passe au second plan.
                IgnorePointer(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: RadialGradient(
                        center: const Alignment(0, -.28),
                        radius: 1.0,
                        colors: [
                          const Color(0xFF041A0C).withValues(alpha: .80 * logoFade),
                          const Color(0xFF041A0C).withValues(alpha: .55 * logoFade),
                          const Color(0xFF041A0C).withValues(alpha: .15 * logoFade),
                        ],
                        stops: const [0, .45, 1],
                      ),
                    ),
                  ),
                ),
                Align(
                  alignment: const Alignment(0, -.30),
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

/// Scène de la marche guidée. [walk] fait avancer la personne (0 à 1), [scene] règle la présence de la scène derrière
/// le logo, [confetti] fait tomber les confettis.
class _WalkPainter extends CustomPainter {
  _WalkPainter({required this.seconds, required this.walk, required this.scene, required this.confetti});

  final double seconds;
  final double walk;
  final double scene;
  final double confetti;

  static const _green = Color(0xFF007A5E);
  static const _brand = Color(0xFF1E8E3E);
  static const _red = Color(0xFFCE1126);
  static const _yellow = Color(0xFFFCD116);
  static const _glow = Color(0xFF7DFFB0);

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    final ground = h * .78;

    // Ciel du soir, quelques étoiles.
    canvas.drawRect(
      Offset.zero & size,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xFF031509), Color(0xFF0A3319), Color(0xFF1C5A33)],
          stops: [0, .55, .78],
        ).createShader(Offset.zero & size),
    );
    final stars = math.Random(7);
    for (var i = 0; i < 40; i++) {
      final twinkle = .35 + .35 * math.sin(seconds * 3 + i);
      canvas.drawCircle(
        Offset(stars.nextDouble() * w, stars.nextDouble() * h * .45),
        stars.nextDouble() * 1.4 + .4,
        Paint()..color = Colors.white.withValues(alpha: twinkle * scene),
      );
    }

    // Deux rangées d'immeubles qui défilent à des vitesses différentes : la caméra suit la marche.
    _skyline(
      canvas,
      size,
      ground,
      seed: 3,
      shift: walk * w * .12,
      minH: .14,
      maxH: .30,
      color: const Color(0xFF0C2E19),
    );
    _skyline(
      canvas,
      size,
      ground,
      seed: 11,
      shift: walk * w * .30,
      minH: .20,
      maxH: .44,
      color: const Color(0xFF07200F),
    );

    // Lampadaires.
    for (var k = -1; k < 4; k++) {
      final x = ((k * .45 + .25) * w - walk * w * .45);
      _streetLight(canvas, Offset(x, ground), h * .26);
    }

    // Trottoir.
    canvas.drawRect(Rect.fromLTWH(0, ground, w, h - ground), Paint()..color = const Color(0xFF10241A));
    canvas.drawLine(
      Offset(0, ground),
      Offset(w, ground),
      Paint()
        ..color = Colors.white.withValues(alpha: .10)
        ..strokeWidth = 2,
    );

    // Personne, itinéraire et arrivée.
    final height = h * .25;
    final feet = Offset(w * (.12 + walk * .56), ground + h * .07);
    final destination = Offset(w * .86, ground + h * .095);
    _route(canvas, feet, destination, height);
    _pin(canvas, destination, height * .32);
    _walker(canvas, feet, height);

    _confetti(canvas, size);
  }

  void _skyline(
    Canvas canvas,
    Size size,
    double ground, {
    required int seed,
    required double shift,
    required double minH,
    required double maxH,
    required Color color,
  }) {
    final w = size.width, h = size.height;
    final random = math.Random(seed);
    var x = -shift - w * .1;
    final body = Paint()..color = color.withValues(alpha: scene);
    while (x < w * 1.2) {
      final width = w * (.10 + random.nextDouble() * .14);
      final height = h * (minH + random.nextDouble() * (maxH - minH));
      final rect = Rect.fromLTWH(x, ground - height, width - 4, height);
      canvas.drawRect(rect, body);
      // Fenêtres allumées.
      final cols = (width / 16).floor().clamp(2, 8);
      final rows = (height / 20).floor();
      for (var r = 1; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          if (random.nextDouble() > .32) continue;
          final flicker = .55 + .25 * math.sin(seconds * 2 + r * 3 + c + seed);
          canvas.drawRect(
            Rect.fromLTWH(rect.left + 6 + c * (rect.width - 12) / cols, rect.top + r * 20, 5, 8),
            Paint()..color = const Color(0xFFFFD27A).withValues(alpha: flicker * scene * .8),
          );
        }
      }
      x += width;
    }
  }

  void _streetLight(Canvas canvas, Offset foot, double height) {
    final top = foot - Offset(0, height);
    canvas.drawLine(
      foot,
      top,
      Paint()
        ..color = const Color(0xFF2B3A31).withValues(alpha: scene)
        ..strokeWidth = 3,
    );
    canvas.drawLine(
      top,
      top + Offset(height * .12, 0),
      Paint()
        ..color = const Color(0xFF2B3A31).withValues(alpha: scene)
        ..strokeWidth = 3,
    );
    final lamp = top + Offset(height * .12, 4);
    canvas.drawCircle(
      lamp,
      height * .55,
      Paint()
        ..shader = RadialGradient(
          colors: [
            const Color(0xFFFFD27A).withValues(alpha: .22 * scene),
            const Color(0x00FFD27A),
          ],
        ).createShader(Rect.fromCircle(center: lamp, radius: height * .55)),
    );
    canvas.drawCircle(lamp, 4, Paint()..color = const Color(0xFFFFE9B0).withValues(alpha: scene));
  }

  /// Itinéraire WAKACM au sol : vert, ligne jaune au centre comme la route du logo, flèches qui avancent.
  /// Il apparaît devant la personne et s'efface derrière elle à mesure qu'elle avance.
  void _route(Canvas canvas, Offset feet, Offset destination, double height) {
    final appear = ((seconds - .15) / .9).clamp(0.0, 1.0);
    if (appear <= 0) return;
    final start = Offset(feet.dx + height * .12, feet.dy + height * .03);
    final path = Path()
      ..moveTo(start.dx, start.dy)
      ..cubicTo(
        start.dx + (destination.dx - start.dx) * .35,
        start.dy + height * .10,
        start.dx + (destination.dx - start.dx) * .65,
        destination.dy - height * .06,
        destination.dx,
        destination.dy,
      );
    final metric = path.computeMetrics().first;
    final drawn = metric.extractPath(0, metric.length * Curves.easeOut.transform(appear));
    canvas.drawPath(
      drawn,
      Paint()
        ..color = _glow.withValues(alpha: .25 * scene)
        ..style = PaintingStyle.stroke
        ..strokeWidth = height * .16
        ..strokeCap = StrokeCap.round
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 10),
    );
    canvas.drawPath(
      drawn,
      Paint()
        ..color = _brand.withValues(alpha: scene)
        ..style = PaintingStyle.stroke
        ..strokeWidth = height * .085
        ..strokeCap = StrokeCap.round,
    );
    // Tirets jaunes qui glissent vers l'arrivée.
    final dash = height * .07, gap = height * .07;
    final available = metric.length * appear;
    for (var d = (seconds * height * .5) % (dash + gap); d < available; d += dash + gap) {
      canvas.drawPath(
        metric.extractPath(d, math.min(d + dash, available)),
        Paint()
          ..color = _yellow.withValues(alpha: scene)
          ..style = PaintingStyle.stroke
          ..strokeWidth = height * .022
          ..strokeCap = StrokeCap.round,
      );
    }
  }

  /// Épingle d'arrivée qui rebondit, entourée d'ondes.
  void _pin(Canvas canvas, Offset tip, double size) {
    final appear = ((seconds - .7) / .4).clamp(0.0, 1.0);
    if (appear <= 0) return;
    for (var i = 0; i < 2; i++) {
      final wave = ((seconds * .9 + i * .5) % 1);
      canvas.drawOval(
        Rect.fromCenter(center: tip, width: size * (.6 + wave * 2.2), height: size * (.2 + wave * .7)),
        Paint()
          ..color = _red.withValues(alpha: (1 - wave) * .6 * scene * appear)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2,
      );
    }
    final bounce = math.sin(seconds * 5).abs() * size * .12 * (1 - walk * .6);
    final scale = Curves.elasticOut.transform(appear);
    canvas.save();
    canvas.translate(tip.dx, tip.dy - bounce);
    canvas.scale(scale);
    final r = size * .38;
    final center = Offset(0, -size + r);
    final pin = Path()
      ..moveTo(0, 0)
      ..cubicTo(-r * .6, -size * .35, -r, -size * .55, -r, center.dy)
      ..arcToPoint(Offset(r, center.dy), radius: Radius.circular(r))
      ..cubicTo(r, -size * .55, r * .6, -size * .35, 0, 0)
      ..close();
    canvas.drawPath(pin, Paint()..color = _red.withValues(alpha: scene));
    canvas.drawCircle(center, r * .42, Paint()..color = Colors.white.withValues(alpha: scene));
    canvas.restore();
  }

  /// Personne de profil qui marche vers la droite en regardant son téléphone, tenu à deux mains devant elle.
  void _walker(Canvas canvas, Offset feet, double height) {
    final alpha = scene;
    // Elle ralentit et s'arrête en arrivant.
    final stride = .40 * (1 - math.pow(walk, 10).toDouble());
    final swing = math.sin(seconds * math.pi * 2 * 1.45) * stride;
    final legLength = height * .46;
    final hip = feet - Offset(0, legLength * math.cos(swing.abs() * .55));
    final shoulder = hip - Offset(-height * .035, height * .30);
    final head = shoulder + Offset(height * .06, -height * .085);
    final phone = shoulder + Offset(height * .17, height * .02);

    Color tone(Color c) => c.withValues(alpha: alpha);
    Paint limb(Color c, double width) => Paint()
      ..color = tone(c)
      ..strokeWidth = width
      ..strokeCap = StrokeCap.round;
    Offset end(Offset from, double angle, double length) =>
        from + Offset(math.sin(angle) * length, math.cos(angle) * length);

    const jeans = Color(0xFF1D2A44), jeansFar = Color(0xFF141D30), shoes = Color(0xFFEDEDED);
    const jacket = Color(0xFF2F6B44), jacketFar = Color(0xFF214B30), skin = Color(0xFF6B4530);

    // Lueur de l'écran sur le visage et devant elle.
    canvas.drawCircle(
      phone,
      height * .38,
      Paint()
        ..shader = RadialGradient(
          colors: [
            _glow.withValues(alpha: .38 * alpha),
            _glow.withValues(alpha: 0),
          ],
        ).createShader(Rect.fromCircle(center: phone, radius: height * .38)),
    );

    // Jambe et bras du côté éloigné.
    final farKnee = end(hip, -swing, legLength * .52);
    final farFoot = end(farKnee, -swing + (swing < 0 ? .4 : 0), legLength * .5);
    canvas.drawLine(hip, farKnee, limb(jeansFar, height * .085));
    canvas.drawLine(farKnee, farFoot, limb(jeansFar, height * .075));
    canvas.drawLine(farFoot, farFoot + Offset(height * .065, 0), limb(shoes.withValues(alpha: .75), height * .05));
    final farElbow = shoulder + Offset(height * .02, height * .14);
    canvas.drawLine(shoulder, farElbow, limb(jacketFar, height * .065));
    canvas.drawLine(farElbow, phone + Offset(-height * .01, height * .01), limb(jacketFar, height * .055));

    // Sac à dos.
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(
          center: shoulder + Offset(-height * .10, height * .13),
          width: height * .11,
          height: height * .2,
        ),
        Radius.circular(height * .03),
      ),
      Paint()..color = tone(const Color(0xFF1A1F1C)),
    );

    // Buste (veste), légèrement penché vers l'écran.
    canvas.drawLine(hip, shoulder, limb(jacket, height * .17));

    // Jambe proche.
    final nearKnee = end(hip, swing, legLength * .52);
    final nearFoot = end(nearKnee, swing + (swing > 0 ? 0 : .4), legLength * .5);
    canvas.drawLine(hip, nearKnee, limb(jeans, height * .09));
    canvas.drawLine(nearKnee, nearFoot, limb(jeans, height * .08));
    canvas.drawLine(nearFoot, nearFoot + Offset(height * .07, 0), limb(shoes, height * .055));

    // Tête penchée vers le téléphone, cheveux courts.
    canvas.drawCircle(head, height * .068, Paint()..color = tone(skin));
    canvas.drawArc(
      Rect.fromCircle(center: head, radius: height * .07),
      math.pi * .95,
      math.pi * 1.1,
      false,
      Paint()
        ..color = tone(const Color(0xFF111111))
        ..style = PaintingStyle.stroke
        ..strokeWidth = height * .03,
    );

    // Bras proche, coude plié, main sur le téléphone.
    final nearElbow = shoulder + Offset(height * .03, height * .15);
    canvas.drawLine(shoulder, nearElbow, limb(jacket, height * .07));
    canvas.drawLine(nearElbow, phone, limb(jacket, height * .06));

    // Téléphone : écran vert WAKACM tourné vers le visage, avec la flèche de guidage.
    canvas.save();
    canvas.translate(phone.dx, phone.dy);
    canvas.rotate(-.9);
    final screen = RRect.fromRectAndRadius(
      Rect.fromCenter(center: Offset.zero, width: height * .05, height: height * .09),
      Radius.circular(height * .01),
    );
    canvas.drawRRect(screen.inflate(height * .006), Paint()..color = tone(const Color(0xFF0B0B0B)));
    canvas.drawRRect(screen, Paint()..color = tone(_glow));
    canvas.restore();
    canvas.drawCircle(phone, height * .016, Paint()..color = tone(skin));
  }

  /// Confettis vert, rouge, jaune qui tombent en tournoyant au moment où le nom apparaît.
  void _confetti(Canvas canvas, Size size) {
    if (confetti <= 0) return;
    final random = math.Random(20);
    const colors = [_green, _red, _yellow, Colors.white];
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
  bool shouldRepaint(_WalkPainter old) =>
      old.seconds != seconds || old.walk != walk || old.scene != scene || old.confetti != confetti;
}
