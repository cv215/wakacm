import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/i18n.dart';
import '../../core/session.dart';
import '../../ui/theme.dart';
import '../../ui/widgets.dart';
import 'auth_scaffold.dart';

/// 03. Connexion — règles de `login.page.ts` : champs requis, essais comptés, serveur qui se réveille, retour vers
/// la page demandée (adresse interne uniquement), puis changement de mot de passe obligatoire si besoin.
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, this.retour, this.email});

  final String? retour;
  final String? email;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  late final _email = TextEditingController(text: widget.email ?? '');
  final _password = TextEditingController();
  final _shown = ValueNotifier(false);
  final _attempt = AttemptState();
  bool _busy = false;
  bool _incomplete = false;
  bool _waking = false;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _shown.dispose();
    _attempt.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_attempt.locked || _busy) return;
    FocusScope.of(context).unfocus();
    _attempt.clear();
    setState(() => _incomplete = _email.text.trim().isEmpty || _password.text.isEmpty);
    if (_incomplete) return;
    setState(() => _busy = true);
    final slow = Timer(const Duration(seconds: 4), () => mounted ? setState(() => _waking = true) : null);
    try {
      await Session.instance.login(_email.text.trim(), _password.text);
      if (!mounted) return;
      // Seules les adresses internes sont acceptées : pas de redirection vers un autre site.
      final retour = widget.retour ?? '';
      final target = RegExp(r'^/(?!/)').hasMatch(retour) ? retour : '/planificateur';
      context.go(Session.instance.user!.mustChangePassword ? '/nouveau-mot-de-passe' : target);
    } catch (error) {
      _attempt.show(error);
    } finally {
      slow.cancel();
      if (mounted) {
        setState(() {
          _waking = false;
          _busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return AuthScaffold(
      photo: 'assets/images/connexion.jpg',
      photoAlignment: const Alignment(0.55, 0),
      heading: t('auth.login'),
      text: t('auth.loginText'),
      child: AutofillGroup(
        child: ListenableBuilder(
          listenable: _attempt,
          builder: (context, _) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_incomplete)
                Padding(
                  padding: const EdgeInsets.only(bottom: 16),
                  child: Notice(text: t('form.required'), kind: NoticeKind.error),
                ),
              AttemptNotice(state: _attempt),
              if (_waking)
                Padding(
                  padding: const EdgeInsets.only(bottom: 16),
                  child: Notice(text: t('auth.waking'), icon: Icons.schedule_rounded),
                ),
              Field(
                label: t('auth.email'),
                child: TextField(
                  controller: _email,
                  keyboardType: TextInputType.emailAddress,
                  autofillHints: const [AutofillHints.username, AutofillHints.email],
                  textInputAction: TextInputAction.next,
                  autocorrect: false,
                  onChanged: (_) => _attempt.clear(),
                  decoration: const InputDecoration(
                    prefixIcon: Icon(Icons.mail_outline_rounded),
                    hintText: 'vous@exemple.cm',
                  ),
                ),
              ),
              Field(
                label: t('auth.password'),
                child: PasswordInput(
                  controller: _password,
                  shown: _shown,
                  autofill: AutofillHints.password,
                  action: TextInputAction.done,
                  onSubmitted: (_) => _submit(),
                ),
              ),
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  onPressed: () => context.push('/mot-de-passe-oublie', extra: _email.text.trim()),
                  child: Text(t('auth.forgot')),
                ),
              ),
              const SizedBox(height: 8),
              BusyButton(
                label: t('auth.login'),
                icon: Icons.arrow_forward_rounded,
                busy: _busy,
                onPressed: _attempt.locked ? null : _submit,
              ),
              const SizedBox(height: 8),
              Divider(color: p.border, height: 32),
              AuthFooter(
                question: t('auth.noAccount'),
                action: t('mobile.signUp'),
                onTap: () => context.pushReplacement('/inscription'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
