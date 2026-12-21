import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/i18n.dart';
import '../core/session.dart';
import 'theme.dart';

enum NoticeKind { info, success, warn, error }

/// Encadré d'information, d'avertissement ou d'erreur (classe `.notice` du site).
class Notice extends StatelessWidget {
  const Notice({super.key, required this.text, this.kind = NoticeKind.info, this.icon, this.child});

  final String text;
  final NoticeKind kind;
  final IconData? icon;
  final Widget? child;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    final dark = Theme.of(context).brightness == Brightness.dark;
    final color = switch (kind) {
      NoticeKind.error => Palette.danger,
      NoticeKind.warn => dark ? const Color(0xFFF0B45A) : Palette.warning,
      NoticeKind.success => p.primary,
      NoticeKind.info => dark ? const Color(0xFF8DB8EA) : Palette.info,
    };
    final symbol =
        icon ??
        switch (kind) {
          NoticeKind.error => Icons.error_outline_rounded,
          NoticeKind.warn => Icons.warning_amber_rounded,
          NoticeKind.success => Icons.check_circle_outline_rounded,
          NoticeKind.info => Icons.info_outline_rounded,
        };
    return Semantics(
      liveRegion: kind == NoticeKind.error,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: color.withValues(alpha: dark ? .16 : .09),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: color.withValues(alpha: .35)),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(symbol, color: color, size: 22),
            const SizedBox(width: 10),
            Expanded(
              child: child ?? Text(text, style: TextStyle(color: p.text, fontSize: 14.5, height: 1.35)),
            ),
          ],
        ),
      ),
    );
  }
}

/// Libellé au-dessus d'un champ, comme sur les formulaires de la maquette.
class Field extends StatelessWidget {
  const Field({super.key, required this.label, required this.child});

  final String label;
  final Widget child;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 14),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(label, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5)),
        const SizedBox(height: 7),
        child,
      ],
    ),
  );
}

/// Mot de passe avec l'œil pour l'afficher ; un même état peut être partagé par deux champs (mot de passe et
/// confirmation), comme sur le site.
class PasswordInput extends StatelessWidget {
  const PasswordInput({
    super.key,
    required this.controller,
    required this.shown,
    this.validator,
    this.autofill,
    this.action = TextInputAction.next,
    this.onSubmitted,
    this.helper,
    this.onChanged,
  });

  final TextEditingController controller;
  final ValueNotifier<bool> shown;
  final String? Function(String?)? validator;
  final String? autofill;
  final TextInputAction action;
  final ValueChanged<String>? onSubmitted;
  final String? helper;
  final ValueChanged<String>? onChanged;

  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: shown,
    builder: (context, visible, _) => TextFormField(
      controller: controller,
      obscureText: !visible,
      validator: validator,
      autofillHints: autofill == null ? null : [autofill!],
      textInputAction: action,
      onFieldSubmitted: onSubmitted,
      onChanged: onChanged,
      autocorrect: false,
      enableSuggestions: false,
      decoration: InputDecoration(
        prefixIcon: const Icon(Icons.lock_outline_rounded),
        helperText: helper,
        // Hors de l'ordre du clavier : « Suivant » passe au champ d'après, pas à l'œil.
        suffixIcon: ExcludeFocusTraversal(
          child: IconButton(
            tooltip: t(visible ? 'auth.hidePassword' : 'auth.showPassword'),
            icon: Icon(visible ? Icons.visibility_off_outlined : Icons.visibility_outlined),
            onPressed: () => shown.value = !visible,
          ),
        ),
      ),
    ),
  );
}

/// Bouton principal qui affiche une roue pendant l'envoi.
class BusyButton extends StatelessWidget {
  const BusyButton({super.key, required this.label, required this.onPressed, this.busy = false, this.icon});

  final String label;
  final VoidCallback? onPressed;
  final bool busy;
  final IconData? icon;

  @override
  Widget build(BuildContext context) => FilledButton(
    onPressed: busy ? null : onPressed,
    child: busy
        ? const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2.6, color: Colors.white))
        : Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Flexible(child: Text(label, overflow: TextOverflow.ellipsis)),
              if (icon != null) ...[const SizedBox(width: 8), Icon(icon, size: 20)],
            ],
          ),
  );
}

/// Choix FR / EN, enregistré dans le compte s'il y en a un.
class LanguageSwitch extends StatelessWidget {
  const LanguageSwitch({super.key, this.onDark = false});

  final bool onDark;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return ListenableBuilder(
      listenable: I18n.instance,
      builder: (context, _) {
        final lang = I18n.instance.lang;
        Widget option(String code) {
          final on = lang == code;
          return Semantics(
            selected: on,
            button: true,
            child: InkWell(
              borderRadius: BorderRadius.circular(20),
              onTap: () => Preferences.setLanguage(code),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 160),
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                decoration: BoxDecoration(
                  color: on ? (onDark ? Colors.white : p.primary) : Colors.transparent,
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Text(
                  code.toUpperCase(),
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 13,
                    color: on ? (onDark ? Palette.greenDark : p.onPrimary) : (onDark ? Colors.white : p.muted),
                  ),
                ),
              ),
            ),
          );
        }

        return Container(
          padding: const EdgeInsets.all(3),
          decoration: BoxDecoration(
            color: onDark ? Colors.white.withValues(alpha: .18) : p.card,
            borderRadius: BorderRadius.circular(24),
            border: Border.all(color: onDark ? Colors.white.withValues(alpha: .3) : p.border),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Padding(
                padding: const EdgeInsets.only(left: 8, right: 4),
                child: Icon(Icons.language_rounded, size: 18, color: onDark ? Colors.white : p.muted),
              ),
              option('fr'),
              option('en'),
            ],
          ),
        );
      },
    );
  }
}

/// Bouton lune / soleil du site.
class ThemeToggle extends StatelessWidget {
  const ThemeToggle({super.key});

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: ThemeController.instance,
    builder: (context, _) {
      final dark = ThemeController.instance.dark;
      return IconButton(
        tooltip: t(dark ? 'common.lightMode' : 'common.darkMode'),
        onPressed: Preferences.toggleTheme,
        icon: Icon(dark ? Icons.light_mode_outlined : Icons.dark_mode_outlined),
      );
    },
  );
}

/// Messages brefs en bas de l'écran (`toast.service.ts`) : succès 5 s, erreurs 8 s.
class Toasts {
  static final messenger = GlobalKey<ScaffoldMessengerState>();

  static void success(String text) => _show(text, Icons.check_circle_rounded, const Color(0xFF1E8E3E), 5);

  static void info(String text) => _show(text, Icons.info_rounded, Palette.info, 5);

  /// Erreur déjà traduite (appareil photo refusé, par exemple).
  static void problem(String text) => _show(text, Icons.error_rounded, Palette.danger, 8);

  static void error(Object error) =>
      _show(I18n.instance.error(ApiError.from(error).code), Icons.error_rounded, Palette.danger, 8);

  static void _show(String text, IconData icon, Color color, int seconds) {
    final state = messenger.currentState;
    if (state == null) return;
    state
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          duration: Duration(seconds: seconds),
          backgroundColor: const Color(0xFF14221A),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          content: Row(
            children: [
              Icon(icon, color: color == Palette.danger ? const Color(0xFFFF8A8A) : const Color(0xFF7FE09B)),
              const SizedBox(width: 10),
              Expanded(
                child: Text(text, style: const TextStyle(color: Colors.white, fontSize: 14.5)),
              ),
            ],
          ),
        ),
      );
  }
}

/// Échec de connexion ou d'inscription : raison, essais restants, ou compte à rebours pendant une attente
/// (`attempt-notice.ts`).
class AttemptState extends ChangeNotifier {
  String _code = '';
  Attempt? _attempt;
  DateTime? _until;
  Timer? _timer;

  int get seconds => _until == null ? 0 : (_until!.difference(DateTime.now()).inMilliseconds / 1000).ceil();
  bool get locked => seconds > 0;

  void show(Object error) {
    final api = ApiError.from(error);
    _code = api.code;
    _attempt = api.attempt;
    final wait = api.attempt?.retryAfterS ?? 0;
    _until = wait > 0 ? DateTime.now().add(Duration(seconds: wait)) : null;
    _timer?.cancel();
    if (_until != null) {
      _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
        if (!locked) timer.cancel();
        notifyListeners();
      });
    }
    notifyListeners();
  }

  void clear() {
    if (_code.isEmpty && _until == null) return;
    _code = '';
    _attempt = null;
    _until = null;
    _timer?.cancel();
    notifyListeners();
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }
}

class AttemptNotice extends StatelessWidget {
  const AttemptNotice({super.key, required this.state});

  final AttemptState state;

  String _pause(int seconds) =>
      seconds >= 3600 ? t('attempts.hours', {'n': seconds ~/ 3600}) : t('attempts.minutes', {'n': seconds ~/ 60});

  String _countdown(int total) {
    final hours = total ~/ 3600;
    final minutes = (total % 3600) ~/ 60;
    final rest = total % 60;
    String two(int v) => v.toString().padLeft(2, '0');
    return hours > 0
        ? '$hours h ${two(minutes)} min ${two(rest)} s'
        : minutes > 0
        ? '$minutes min ${two(rest)} s'
        : '$rest s';
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: state,
    builder: (context, _) {
      final attempt = state._attempt;
      if (state.locked) {
        return Padding(
          padding: const EdgeInsets.only(bottom: 16),
          child: Notice(
            text: '',
            kind: NoticeKind.warn,
            icon: Icons.schedule_rounded,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(t('attempts.locked'), style: const TextStyle(fontWeight: FontWeight.w800)),
                const SizedBox(height: 4),
                Text.rich(
                  TextSpan(
                    children: [
                      TextSpan(text: '${t('attempts.retryIn')} '),
                      TextSpan(
                        text: _countdown(state.seconds),
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontFeatures: [FontFeature.tabularFigures()],
                        ),
                      ),
                    ],
                  ),
                ),
                if (attempt != null) ...[
                  const SizedBox(height: 4),
                  Text(
                    attempt.attemptsLeft == 1
                        ? t('attempts.thenLast', {'pause': _pause(attempt.nextPauseS)})
                        : t('attempts.then', {'n': attempt.attemptsLeft}),
                    style: const TextStyle(fontSize: 13),
                  ),
                ],
              ],
            ),
          ),
        );
      }
      // L'attente terminée, le message disparaît : on peut réessayer.
      if (state._code.isEmpty || state._until != null) return const SizedBox.shrink();
      final warning = attempt == null
          ? null
          : attempt.attemptsLeft == 1
          ? t('attempts.lastBefore', {'pause': _pause(attempt.nextPauseS)})
          : t('attempts.left', {'n': attempt.attemptsLeft, 'pause': _pause(attempt.nextPauseS)});
      return Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: Notice(
          text: '',
          kind: NoticeKind.error,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(I18n.instance.error(state._code)),
              if (warning != null) ...[const SizedBox(height: 4), Text(warning, style: const TextStyle(fontSize: 13))],
            ],
          ),
        ),
      );
    },
  );
}

/// Écran vide ou d'attente, centré.
class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.icon, required this.text, this.action});

  final IconData icon;
  final String text;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(color: p.primarySoft, shape: BoxShape.circle),
              child: Icon(icon, size: 34, color: p.primary),
            ),
            const SizedBox(height: 16),
            Text(
              text,
              textAlign: TextAlign.center,
              style: TextStyle(color: p.muted, fontSize: 15, height: 1.4),
            ),
            if (action != null) ...[const SizedBox(height: 18), action!],
          ],
        ),
      ),
    );
  }
}

/// Renvoie le chiffre seul, pour les champs de code.
final digitsOnly = FilteringTextInputFormatter.digitsOnly;
