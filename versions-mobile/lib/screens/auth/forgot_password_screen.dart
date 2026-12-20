import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api.dart';
import '../../core/i18n.dart';
import '../../ui/forms.dart' as rules;
import '../../ui/theme.dart';
import '../../ui/widgets.dart';
import 'auth_scaffold.dart';

const _resendDelay = 60;

enum _Step { email, code, password }

/// 04. Mot de passe oublié — même parcours que `forgot-password.page.ts` : code à 6 chiffres reçu par e-mail (nouvel
/// envoi possible après 60 s), vérification dès le sixième chiffre, puis nouveau mot de passe.
class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key, this.email});

  final String? email;

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  final _emailForm = GlobalKey<FormState>();
  final _passwordForm = GlobalKey<FormState>();
  late final _email = TextEditingController(text: widget.email ?? '');
  final _code = TextEditingController();
  final _codeFocus = FocusNode();
  final _password = TextEditingController();
  final _confirmation = TextEditingController();
  final _shown = ValueNotifier(false);
  _Step _step = _Step.email;
  bool _busy = false;
  String _error = '';
  int _wait = 0;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (_wait > 0 && mounted) setState(() => _wait--);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    for (final c in [_email, _code, _password, _confirmation]) {
      c.dispose();
    }
    _codeFocus.dispose();
    _shown.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _error = '';
    });
    try {
      await action();
    } catch (error) {
      final code = ApiError.from(error).code;
      setState(() {
        _error = I18n.instance.error(code);
        if (code == 'RESET_CODE_EXPIRED') {
          // Code usé ou périmé : on en redemande un, et le mot de passe déjà saisi n'est pas perdu.
          _step = _Step.code;
          _code.clear();
          _wait = 0;
        } else if (code == 'RESET_CODE_INVALID') {
          _code.clear();
          _codeFocus.requestFocus();
        }
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submitEmail() async {
    _email.text = _email.text.trim();
    if (_emailForm.currentState!.validate()) await _send();
  }

  Future<void> _send() => _run(() async {
    await Api.instance.post<void>('/auth/forgot-password', {'email': _email.text});
    setState(() {
      _code.clear();
      _step = _Step.code;
      _wait = _resendDelay;
    });
    _codeFocus.requestFocus();
  });

  Future<void> _submitCode() async {
    if (_code.text.length != 6) return;
    await _run(() async {
      await Api.instance.post<void>('/auth/verify-reset-code', {'email': _email.text, 'code': _code.text});
      setState(() => _step = _Step.password);
    });
  }

  Future<void> _submitPassword() async {
    if (!_passwordForm.currentState!.validate()) return;
    await _run(() async {
      await Api.instance.post<void>('/auth/reset-password', {
        'email': _email.text,
        'code': _code.text,
        'password': _password.text,
      });
      Toasts.success(t('auth.resetDone'));
      if (mounted) context.go('/connexion', extra: _email.text);
    });
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    final (heading, text, icon) = switch (_step) {
      _Step.email => ('auth.forgotTitle', 'auth.forgotText', Icons.mail_outline_rounded),
      _Step.code => ('auth.codeTitle', 'auth.codeText', Icons.mark_email_read_outlined),
      _Step.password => ('auth.resetTitle', 'auth.resetText', Icons.lock_outline_rounded),
    };
    return AuthScaffold(
      heading: t(heading),
      text: t(text, {'email': _email.text}),
      icon: icon,
      back: '/connexion',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(
            label: t('auth.codeProgress'),
            child: Row(
              children: [
                for (final step in _Step.values)
                  Expanded(
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 250),
                      height: 5,
                      margin: const EdgeInsets.symmetric(horizontal: 3),
                      decoration: BoxDecoration(
                        color: step.index <= _step.index ? p.primary : p.border,
                        borderRadius: BorderRadius.circular(3),
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          if (_error.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: Notice(text: _error, kind: NoticeKind.error),
            ),
          ...switch (_step) {
            _Step.email => [
              Form(
                key: _emailForm,
                child: Field(
                  label: t('auth.email'),
                  child: TextFormField(
                    controller: _email,
                    keyboardType: TextInputType.emailAddress,
                    autofillHints: const [AutofillHints.email],
                    autocorrect: false,
                    validator: rules.email,
                    onFieldSubmitted: (_) => _submitEmail(),
                    decoration: const InputDecoration(
                      prefixIcon: Icon(Icons.mail_outline_rounded),
                      hintText: 'vous@exemple.cm',
                    ),
                  ),
                ),
              ),
              BusyButton(
                label: t(_busy ? 'auth.sending' : 'auth.sendCode'),
                icon: Icons.send_rounded,
                busy: _busy,
                onPressed: _submitEmail,
              ),
            ],
            _Step.code => [
              Field(
                label: t('auth.code'),
                child: TextField(
                  controller: _code,
                  focusNode: _codeFocus,
                  keyboardType: TextInputType.number,
                  autofillHints: const [AutofillHints.oneTimeCode],
                  inputFormatters: [digitsOnly],
                  maxLength: 6,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, letterSpacing: 12),
                  decoration: const InputDecoration(counterText: '', hintText: '••••••'),
                  onChanged: (value) {
                    setState(() {});
                    // Le code est vérifié dès le sixième chiffre.
                    if (value.length == 6 && !_busy) _submitCode();
                  },
                ),
              ),
              BusyButton(
                label: t(_busy ? 'auth.checking' : 'auth.checkCode'),
                icon: Icons.arrow_forward_rounded,
                busy: _busy,
                onPressed: _code.text.length == 6 ? _submitCode : null,
              ),
              const SizedBox(height: 14),
              Text(t('auth.codeSpam'), style: TextStyle(color: p.muted, fontSize: 13, height: 1.4)),
              const SizedBox(height: 12),
              OutlinedButton(
                onPressed: _busy || _wait > 0 ? null : _send,
                child: Text(_wait > 0 ? t('auth.resendCodeIn', {'n': _wait}) : t('auth.resendCode')),
              ),
              TextButton(
                onPressed: () => setState(() {
                  _step = _Step.email;
                  _error = '';
                  _code.clear();
                }),
                child: Text(t('auth.otherEmail')),
              ),
            ],
            _Step.password => [
              Form(
                key: _passwordForm,
                child: Column(
                  children: [
                    Field(
                      label: t('auth.newPassword'),
                      child: PasswordInput(
                        controller: _password,
                        shown: _shown,
                        autofill: AutofillHints.newPassword,
                        validator: rules.password,
                        helper: t('form.password'),
                      ),
                    ),
                    Field(
                      label: t('auth.confirm'),
                      child: PasswordInput(
                        controller: _confirmation,
                        shown: _shown,
                        autofill: AutofillHints.newPassword,
                        action: TextInputAction.done,
                        validator: rules.samePassword(() => _password.text),
                        onSubmitted: (_) => _submitPassword(),
                      ),
                    ),
                  ],
                ),
              ),
              BusyButton(
                label: t('auth.savePassword'),
                icon: Icons.check_rounded,
                busy: _busy,
                onPressed: _submitPassword,
              ),
            ],
          },
          const SizedBox(height: 10),
          TextButton.icon(
            onPressed: () => context.go('/connexion', extra: _email.text.trim()),
            icon: const Icon(Icons.arrow_back_rounded, size: 18),
            label: Text(t('auth.backToLogin')),
          ),
        ],
      ),
    );
  }
}
