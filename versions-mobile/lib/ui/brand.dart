import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import 'theme.dart';

/// Emblème de la maquette : une épingle rouge plantée sur des collines vertes, traversées par une route jaune.
class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.size = 64});

  final double size;

  @override
  Widget build(BuildContext context) => SizedBox.square(
    dimension: size,
    child: CustomPaint(painter: _MarkPainter()),
  );
}

class _MarkPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    // Collines.
    final back = Path()
      ..moveTo(0, h * .98)
      ..quadraticBezierTo(w * .22, h * .46, w * .52, h * .56)
      ..quadraticBezierTo(w * .82, h * .64, w, h * .98)
      ..close();
    canvas.drawPath(back, Paint()..color = Palette.greenDark);
    final front = Path()
      ..moveTo(w * .06, h * .98)
      ..quadraticBezierTo(w * .38, h * .62, w * .7, h * .72)
      ..quadraticBezierTo(w * .9, h * .8, w * .98, h * .98)
      ..close();
    canvas.drawPath(front, Paint()..color = Palette.green);
    // Route.
    final road = Path()
      ..moveTo(w * .36, h * .98)
      ..quadraticBezierTo(w * .44, h * .82, w * .5, h * .7);
    canvas.drawPath(
      road,
      Paint()
        ..color = Palette.yellow
        ..style = PaintingStyle.stroke
        ..strokeWidth = w * .07
        ..strokeCap = StrokeCap.round,
    );
    // Épingle.
    final cx = w * .55;
    final top = h * .02;
    final r = w * .2;
    final pin = Path()
      ..moveTo(cx, h * .66)
      ..cubicTo(cx - r * .55, h * .5, cx - r, top + r * 1.4, cx - r, top + r)
      ..arcToPoint(Offset(cx + r, top + r), radius: Radius.circular(r))
      ..cubicTo(cx + r, top + r * 1.4, cx + r * .55, h * .5, cx, h * .66)
      ..close();
    canvas.drawShadow(pin, Colors.black, 2, false);
    canvas.drawPath(pin, Paint()..color = Palette.red);
    canvas.drawCircle(Offset(cx, top + r), r * .42, Paint()..color = Colors.white);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Nom « WAKACM » aux couleurs de la maquette, avec la devise sous le nom si demandé.
class BrandName extends StatelessWidget {
  const BrandName({super.key, this.size = 30, this.tagline = false, this.light = false});

  final double size;
  final bool tagline;
  final bool light;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    // « WAKA » reste vert partout : vert vif sur une photo ou un fond sombre, vert foncé sur fond clair.
    final waka = light
        ? const Color(0xFF34C85A)
        : (Theme.of(context).brightness == Brightness.dark ? p.primary : Palette.greenDark);
    final shadows = light ? const [Shadow(color: Colors.black54, blurRadius: 10)] : null;
    final style = TextStyle(
      fontSize: size,
      fontWeight: FontWeight.w900,
      letterSpacing: -.5,
      height: 1,
      shadows: shadows,
    );
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text.rich(
          TextSpan(
            children: [
              TextSpan(
                text: 'WAKA',
                style: style.copyWith(color: waka),
              ),
              TextSpan(
                text: 'C',
                style: style.copyWith(color: Palette.red),
              ),
              TextSpan(
                text: 'M',
                style: style.copyWith(color: light ? Palette.yellow : const Color(0xFFE0A800)),
              ),
            ],
          ),
        ),
        if (tagline) ...[
          SizedBox(height: size * .18),
          Text(
            t('mobile.tagline'),
            style: TextStyle(
              fontSize: size * .42,
              fontWeight: FontWeight.w600,
              color: light ? Colors.white.withValues(alpha: .92) : p.muted,
            ),
          ),
        ],
      ],
    );
  }
}

/// Emblème et nom ensemble, en tête des écrans de compte.
class BrandLockup extends StatelessWidget {
  const BrandLockup({super.key, this.markSize = 72, this.nameSize = 30, this.tagline = true, this.light = false});

  final double markSize;
  final double nameSize;
  final bool tagline;
  final bool light;

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      BrandMark(size: markSize),
      const SizedBox(height: 6),
      BrandName(size: nameSize, tagline: tagline, light: light),
    ],
  );
}
