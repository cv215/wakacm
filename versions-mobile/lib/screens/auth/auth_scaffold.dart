import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../ui/brand.dart';
import '../../ui/theme.dart';
import '../../ui/widgets.dart';

/// Mise en page commune des écrans de compte de la maquette : retour, emblème, titre, texte, formulaire.
class AuthScaffold extends StatelessWidget {
  const AuthScaffold({
    super.key,
    required this.heading,
    required this.text,
    required this.child,
    this.icon,
    this.back = '/',
    this.photo,
    this.photoAlignment = Alignment.center,
  });

  final String heading;
  final String text;
  final Widget child;

  /// Icône ronde à la place de l'emblème (mot de passe oublié : enveloppe, cadenas…).
  final IconData? icon;
  final String? back;

  /// Photo de fond (inscription : Yaoundé). Le texte passe en blanc sur un voile vert et le formulaire est posé
  /// sur une carte, pour rester lisible quel que soit le thème.
  final String? photo;

  /// Partie de la photo à garder visible (le bâtiment principal).
  final Alignment photoAlignment;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    final photo = this.photo;
    final onPhoto = photo != null;
    return Scaffold(
      extendBodyBehindAppBar: onPhoto,
      backgroundColor: onPhoto ? const Color(0xFF0B3A1A) : null,
      appBar: AppBar(
        backgroundColor: onPhoto ? Colors.transparent : null,
        foregroundColor: onPhoto ? Colors.white : null,
        surfaceTintColor: onPhoto ? Colors.transparent : null,
        systemOverlayStyle: onPhoto ? SystemUiOverlayStyle.light : null,
        leading: back == null
            ? null
            : IconButton(
                tooltip: MaterialLocalizations.of(context).backButtonTooltip,
                icon: const Icon(Icons.arrow_back_rounded),
                onPressed: () => context.canPop() ? context.pop() : context.go(back!),
              ),
        automaticallyImplyLeading: false,
        actions: [
          const ThemeToggle(),
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: LanguageSwitch(onDark: onPhoto),
          ),
        ],
      ),
      body: Stack(
        fit: StackFit.expand,
        children: [
          if (photo != null) ...[
            // La photo occupe le haut de l'écran, cadrée sur son sujet, puis se fond dans le vert sous le formulaire.
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              height: MediaQuery.sizeOf(context).height * 0.52,
              child: Image.asset(
                photo,
                fit: BoxFit.cover,
                alignment: photoAlignment,
                errorBuilder: (_, _, _) => const SizedBox.shrink(),
              ),
            ),
            const DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0xB30B3A1A), Color(0x400E4D22), Color(0x590E4D22), Color(0xFF0B3A1A)],
                  stops: [0, .2, .36, .52],
                ),
              ),
            ),
          ],
          _content(context, p, onPhoto),
        ],
      ),
    );
  }

  Widget _content(BuildContext context, Palette p, bool onPhoto) => SafeArea(
    top: onPhoto,
    child: LayoutBuilder(
      builder: (context, box) => SingleChildScrollView(
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        padding: const EdgeInsets.fromLTRB(24, 4, 24, 24),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 460),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(
                  child: icon == null
                      ? BrandLockup(markSize: 58, nameSize: 24, tagline: false, light: onPhoto)
                      : Container(
                          padding: const EdgeInsets.all(20),
                          decoration: BoxDecoration(color: p.primarySoft, shape: BoxShape.circle),
                          child: Icon(icon, size: 40, color: p.primary),
                        ),
                ),
                const SizedBox(height: 18),
                Text(
                  heading,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 26,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -.4,
                    color: onPhoto ? Colors.white : null,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  text,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: onPhoto ? Colors.white : p.muted,
                    fontSize: 15,
                    height: 1.4,
                    fontWeight: onPhoto ? FontWeight.w600 : null,
                    shadows: onPhoto ? const [Shadow(color: Colors.black54, blurRadius: 8)] : null,
                  ),
                ),
                const SizedBox(height: 24),
                if (onPhoto)
                  Material(
                    color: p.card,
                    elevation: 6,
                    shadowColor: Colors.black38,
                    borderRadius: BorderRadius.circular(24),
                    child: Padding(padding: const EdgeInsets.fromLTRB(18, 20, 18, 12), child: child),
                  )
                else
                  child,
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

/// Ligne de bas d'écran : « Pas encore de compte ? S'inscrire ».
class AuthFooter extends StatelessWidget {
  const AuthFooter({super.key, this.question, required this.action, required this.onTap});

  final String? question;
  final String action;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Padding(
      padding: const EdgeInsets.only(top: 18),
      child: Wrap(
        alignment: WrapAlignment.center,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          if (question != null) Text(question!, style: TextStyle(color: p.muted, fontSize: 15)),
          TextButton(onPressed: onTap, child: Text(action)),
        ],
      ),
    );
  }
}
