import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import 'theme.dart';

/// Fenêtres de WAKACM : une carte arrondie qui monte du bas de l'écran (à portée du pouce), une pastille animée,
/// un titre, un texte et de grands boutons. Toutes les fenêtres de l'application passent par ici pour avoir le même
/// aspect et la même animation, dans la langue choisie dans l'application.
///
/// Les durées et courbes sont communes ([PopupMotion]) pour que les apparitions restent synchrones d'une fenêtre à
/// l'autre.
abstract final class PopupMotion {
  static const enter = Duration(milliseconds: 340);
  static const exit = Duration(milliseconds: 220);
  static const curve = Curves.easeOutCubic;
}

/// Vrai pendant l'animation d'ouverture de l'application (`main.dart` le passe à faux quand elle se termine).
final ValueNotifier<bool> introPlaying = ValueNotifier(false);

/// Attend la fin de l'animation d'ouverture : une fenêtre ne doit pas jouer son entrée cachée derrière elle.
Future<void> afterIntro() async {
  if (!introPlaying.value) return;
  final done = Completer<void>();
  void listener() {
    if (!introPlaying.value && !done.isCompleted) done.complete();
  }

  introPlaying.addListener(listener);
  await done.future;
  introPlaying.removeListener(listener);
  // Laisse la page d'arrivée apparaître avant que la fenêtre monte.
  await Future<void>.delayed(const Duration(milliseconds: 180));
}

/// Ouvre une fenêtre WAKACM. [dismissible] : un appui à côté ou le bouton retour la ferment (résultat null).
Future<T?> showPopup<T>(BuildContext context, {required WidgetBuilder builder, bool dismissible = true}) async {
  await afterIntro();
  if (!context.mounted) return null;
  return _push<T>(context, builder: builder, dismissible: dismissible);
}

Future<T?> _push<T>(BuildContext context, {required WidgetBuilder builder, required bool dismissible}) =>
    Navigator.of(context, rootNavigator: true).push<T>(
      PageRouteBuilder<T>(
        opaque: false,
        barrierDismissible: dismissible,
        barrierColor: Colors.black.withValues(alpha: .55),
        barrierLabel: MaterialLocalizations.of(context).modalBarrierDismissLabel,
        transitionDuration: PopupMotion.enter,
        reverseTransitionDuration: PopupMotion.exit,
        pageBuilder: (context, _, _) => PopScope(
          canPop: dismissible,
          child: SafeArea(
            child: Align(
              alignment: Alignment.bottomCenter,
              child: Padding(
                // Le clavier (mot de passe à saisir) pousse la carte vers le haut.
                padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 520),
                  child: Material(type: MaterialType.transparency, child: builder(context)),
                ),
              ),
            ),
          ),
        ),
        transitionsBuilder: (_, animation, _, child) {
          final curve = CurvedAnimation(parent: animation, curve: PopupMotion.curve, reverseCurve: Curves.easeInCubic);
          return FadeTransition(
            opacity: curve,
            child: SlideTransition(
              position: Tween(begin: const Offset(0, .08), end: Offset.zero).animate(curve),
              child: ScaleTransition(scale: Tween(begin: .97, end: 1.0).animate(curve), child: child),
            ),
          );
        },
      ),
    );

/// Couleur de la pastille : action normale, mise en garde ou action définitive.
enum PopupTone { brand, warning, danger }

/// Contenu d'une fenêtre : pastille, titre, texte, contenu libre, bouton principal et bouton secondaire.
class PopupCard extends StatelessWidget {
  const PopupCard({
    super.key,
    required this.icon,
    required this.title,
    this.text,
    this.tone = PopupTone.brand,
    this.pulse = false,
    this.content = const [],
    this.action,
    this.actionIcon,
    this.onAction,
    this.secondary,
    this.onSecondary,
  });

  final IconData icon;
  final String title;
  final String? text;
  final PopupTone tone;
  final bool pulse;
  final List<Widget> content;

  /// Null : pas de bouton principal (les choix sont dans [content]).
  final String? action;
  final IconData? actionIcon;

  /// Null : bouton grisé (par exemple tant qu'un champ obligatoire est vide).
  final VoidCallback? onAction;
  final String? secondary;
  final VoidCallback? onSecondary;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    final color = switch (tone) {
      PopupTone.brand => Palette.green,
      PopupTone.warning => Palette.warning,
      PopupTone.danger => Palette.danger,
    };
    final style = FilledButton.styleFrom(
      minimumSize: const Size.fromHeight(54),
      backgroundColor: tone == PopupTone.danger ? Palette.danger : null,
      foregroundColor: tone == PopupTone.danger ? Colors.white : null,
      textStyle: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
    );
    return Container(
      margin: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: p.card,
        borderRadius: BorderRadius.circular(28),
        boxShadow: const [BoxShadow(color: Color(0x40000000), blurRadius: 30, offset: Offset(0, 12))],
      ),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(24, 26, 24, 18),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: PulseBadge(icon: icon, color: color, pulse: pulse),
            ),
            const SizedBox(height: 16),
            Text(
              title,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, letterSpacing: -.3, height: 1.2),
            ),
            if (text != null) ...[
              const SizedBox(height: 8),
              Text(
                text!,
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 15, height: 1.4, color: p.muted),
              ),
            ],
            const SizedBox(height: 20),
            ...content,
            if (action != null && actionIcon != null)
              FilledButton.icon(style: style, onPressed: onAction, icon: Icon(actionIcon), label: Text(action!))
            else if (action != null)
              FilledButton(style: style, onPressed: onAction, child: Text(action!)),
            if (secondary != null) ...[
              const SizedBox(height: 6),
              TextButton(
                style: TextButton.styleFrom(
                  minimumSize: const Size.fromHeight(48),
                  foregroundColor: p.text,
                  textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
                ),
                onPressed: onSecondary,
                child: Text(secondary!),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Ligne « icône + phrase » pour lister ce qu'apporte une autorisation.
class PopupPoint extends StatelessWidget {
  const PopupPoint({super.key, required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(color: p.primarySoft, borderRadius: BorderRadius.circular(12)),
            child: Icon(icon, size: 21, color: p.primary),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.only(top: 9),
              child: Text(text, style: const TextStyle(fontSize: 15, height: 1.35, fontWeight: FontWeight.w600)),
            ),
          ),
        ],
      ),
    );
  }
}

/// Encadré jaune « à savoir » (par exemple : la fenêtre suivante est celle du téléphone, dans sa langue).
class PopupNote extends StatelessWidget {
  const PopupNote({super.key, required this.text});

  final String text;

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(top: 4, bottom: 18),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      color: Palette.warning.withValues(alpha: .10),
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: Palette.warning.withValues(alpha: .35)),
    ),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Icon(Icons.info_outline_rounded, color: Palette.warning, size: 21),
        const SizedBox(width: 10),
        Expanded(child: Text(text, style: const TextStyle(fontSize: 13.5, height: 1.4))),
      ],
    ),
  );
}

/// Pastille ronde de la fenêtre ; avec [pulse], des ondes s'élargissent autour (attente, position qui se cherche).
/// L'icône apparaît avec un léger rebond, en même temps que la carte monte.
class PulseBadge extends StatefulWidget {
  const PulseBadge({super.key, required this.icon, this.color = Palette.green, this.pulse = false});

  final IconData icon;
  final Color color;
  final bool pulse;

  @override
  State<PulseBadge> createState() => _PulseBadgeState();
}

class _PulseBadgeState extends State<PulseBadge> with TickerProviderStateMixin {
  late final AnimationController _waves = AnimationController(vsync: this, duration: const Duration(seconds: 2));
  late final AnimationController _pop = AnimationController(vsync: this, duration: const Duration(milliseconds: 520))
    ..forward();

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final reduce = MediaQuery.of(context).disableAnimations;
    if (reduce) {
      _waves.stop();
      _pop.value = 1;
    } else if (widget.pulse && !_waves.isAnimating) {
      _waves.repeat();
    }
  }

  @override
  void dispose() {
    _waves.dispose();
    _pop.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = widget.color;
    final dark = Color.lerp(color, Colors.black, .28)!;
    // Une seule couche repeinte à chaque image : le reste de la fenêtre ne bouge pas.
    return RepaintBoundary(
      child: SizedBox.square(
        dimension: 108,
        child: AnimatedBuilder(
          animation: Listenable.merge([_waves, _pop]),
          builder: (context, _) => Stack(
            alignment: Alignment.center,
            children: [
              if (widget.pulse)
                for (final shift in [0.0, .5])
                  Builder(
                    builder: (context) {
                      final v = (_waves.value + shift) % 1;
                      return Container(
                        width: 44 + 64 * v,
                        height: 44 + 64 * v,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: color.withValues(alpha: .28 * (1 - v)),
                        ),
                      );
                    },
                  )
              else
                Container(
                  width: 92,
                  height: 92,
                  decoration: BoxDecoration(shape: BoxShape.circle, color: color.withValues(alpha: .12)),
                ),
              Transform.scale(
                scale: Curves.elasticOut.transform(_pop.value).clamp(0, 1.2),
                child: Container(
                  width: 58,
                  height: 58,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: LinearGradient(colors: [color, dark]),
                    boxShadow: [
                      BoxShadow(color: color.withValues(alpha: .35), blurRadius: 16, offset: const Offset(0, 6)),
                    ],
                  ),
                  child: Icon(widget.icon, color: Colors.white, size: 30),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Avant d'envoyer vers les réglages d'Android (qui s'affichent dans la langue du téléphone) : explique quoi y faire.
/// [permission] : réglages de l'application (autorisation refusée) ; sinon, réglage « Position » du téléphone.
Future<bool> showSettingsGuide(BuildContext context, {required bool permission}) async {
  final go = await showPopup<bool>(
    context,
    builder: (context) => PopupCard(
      icon: permission ? Icons.location_off_rounded : Icons.gps_off_rounded,
      tone: PopupTone.warning,
      title: t(permission ? 'mobile.settings.deniedTitle' : 'mobile.settings.offTitle'),
      text: t(permission ? 'mobile.settings.deniedText' : 'mobile.settings.offText'),
      content: [PopupNote(text: t(permission ? 'mobile.settings.deniedSteps' : 'mobile.settings.offSteps'))],
      action: t('mobile.gpsSettings'),
      actionIcon: Icons.settings_rounded,
      onAction: () => Navigator.of(context).pop(true),
      secondary: t('common.cancel'),
      onSecondary: () => Navigator.of(context).pop(false),
    ),
  );
  return go ?? false;
}
