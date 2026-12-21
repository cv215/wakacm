import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import 'theme.dart';

/// Emblème MyWakaCM : un W vert traversé d'une route, le drapeau du Cameroun et une épingle rouge.
/// Image vectorielle rendue en 1024 px (assets/brand/mark.png, source : assets/brand/mywakacm-mark.svg) : nette à toute taille.
class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.size = 64});

  final double size;

  @override
  Widget build(BuildContext context) => Image.asset(
    'assets/brand/mark.png',
    width: size,
    height: size,
    filterQuality: FilterQuality.high,
    semanticLabel: 'MyWakaCM',
  );
}

/// Nom « MyWakaCM » : « My » vert, « Waka » rouge, « CM » jaune ; la devise sous le nom si demandé.
class BrandName extends StatelessWidget {
  const BrandName({super.key, this.size = 30, this.tagline = false, this.light = false});

  final double size;
  final bool tagline;
  final bool light;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    final dark = light || Theme.of(context).brightness == Brightness.dark;
    // Vert vif et rouge clair sur une photo ou un fond sombre ; vert et rouge francs sur fond clair.
    final green = dark ? const Color(0xFF34C85A) : const Color(0xFF1E8E3E);
    final red = dark ? const Color(0xFFFF4D5E) : Palette.red;
    // Jaune du drapeau sur fond sombre ; jaune plus soutenu sur fond clair pour rester lisible (comme le site).
    final yellow = dark ? Palette.yellow : const Color(0xFFD99A00);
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
                text: 'My',
                style: style.copyWith(color: green),
              ),
              TextSpan(
                text: 'Waka',
                style: style.copyWith(color: red),
              ),
              TextSpan(
                text: 'CM',
                style: style.copyWith(color: yellow),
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
