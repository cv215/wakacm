import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/i18n.dart';
import '../../core/session.dart';
import '../../ui/forms.dart' as rules;
import '../../ui/theme.dart';
import '../../ui/widgets.dart';
import 'auth_scaffold.dart';

/// 02. Inscription — règles de `register.page.ts` : prénom et nom (80 caractères max), téléphone camerounais
/// normalisé en +237, e-mail, mot de passe de 10 caractères avec lettre et chiffre, confirmation identique.
class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _form = GlobalKey<FormState>();
  final _firstName = TextEditingController();
  final _lastName = TextEditingController();
  final _phone = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _confirmation = TextEditingController();
  final _shown = ValueNotifier(false);
  final _attempt = AttemptState();
  bool _busy = false;
  AutovalidateMode _validate = AutovalidateMode.disabled;

  @override
  void dispose() {
    for (final c in [_firstName, _lastName, _phone, _email, _password, _confirmation]) {
      c.dispose();
    }
    _shown.dispose();
    _attempt.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() => _validate = AutovalidateMode.onUserInteraction);
    if (!_form.currentState!.validate() || _attempt.locked) return;
    FocusScope.of(context).unfocus();
    setState(() => _busy = true);
    _attempt.clear();
    try {
      await Session.instance.register({
        'firstName': _firstName.text,
        'lastName': _lastName.text,
        'phone': rules.normalizePhone(_phone.text),
        'email': _email.text.trim(),
        'password': _password.text,
      });
      if (mounted) context.go('/planificateur');
    } catch (error) {
      _attempt.show(error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return AuthScaffold(
      photo: 'assets/images/inscription.jpg',
      photoAlignment: const Alignment(0.05, 0),
      heading: t('auth.registerTitle'),
      text: t('auth.registerText'),
      child: Form(
        key: _form,
        autovalidateMode: _validate,
        child: AutofillGroup(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              AttemptNotice(state: _attempt),
              Field(
                label: t('auth.firstName'),
                child: TextFormField(
                  controller: _firstName,
                  textCapitalization: TextCapitalization.words,
                  autofillHints: const [AutofillHints.givenName],
                  textInputAction: TextInputAction.next,
                  validator: (v) => rules.requiredMax(v, 80),
                  decoration: const InputDecoration(prefixIcon: Icon(Icons.person_outline_rounded)),
                ),
              ),
              Field(
                label: t('auth.lastName'),
                child: TextFormField(
                  controller: _lastName,
                  textCapitalization: TextCapitalization.words,
                  autofillHints: const [AutofillHints.familyName],
                  textInputAction: TextInputAction.next,
                  validator: (v) => rules.requiredMax(v, 80),
                  decoration: const InputDecoration(prefixIcon: Icon(Icons.person_outline_rounded)),
                ),
              ),
              Field(
                label: t('auth.email'),
                child: TextFormField(
                  controller: _email,
                  keyboardType: TextInputType.emailAddress,
                  autofillHints: const [AutofillHints.email],
                  textInputAction: TextInputAction.next,
                  autocorrect: false,
                  validator: rules.email,
                  decoration: const InputDecoration(
                    prefixIcon: Icon(Icons.mail_outline_rounded),
                    hintText: 'vous@exemple.cm',
                  ),
                ),
              ),
              Field(
                label: t('auth.phone'),
                child: TextFormField(
                  controller: _phone,
                  keyboardType: TextInputType.phone,
                  autofillHints: const [AutofillHints.telephoneNumber],
                  textInputAction: TextInputAction.next,
                  validator: rules.phone,
                  decoration: InputDecoration(
                    hintText: '6 99 00 11 22',
                    prefixIcon: Padding(
                      padding: const EdgeInsets.only(left: 14, right: 8),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const _Flag(),
                          const SizedBox(width: 8),
                          Text(
                            '+237',
                            style: TextStyle(fontWeight: FontWeight.w700, color: p.text),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
              Field(
                label: t('auth.password'),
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
                  onSubmitted: (_) => _submit(),
                ),
              ),
              const SizedBox(height: 6),
              BusyButton(
                label: t('auth.register'),
                icon: Icons.arrow_forward_rounded,
                busy: _busy,
                onPressed: _attempt.locked ? null : _submit,
              ),
              const SizedBox(height: 12),
              Text.rich(
                TextSpan(
                  children: [
                    TextSpan(text: '${t('mobile.terms')} '),
                    WidgetSpan(
                      alignment: PlaceholderAlignment.baseline,
                      baseline: TextBaseline.alphabetic,
                      child: GestureDetector(
                        // Ouvert dans l'application : pas besoin du navigateur ni du réseau pour le lire.
                        onTap: () => context.push('/confidentialite'),
                        child: Text(
                          t('mobile.legal'),
                          style: TextStyle(
                            color: p.primary,
                            fontWeight: FontWeight.w700,
                            decoration: TextDecoration.underline,
                            fontSize: 13,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
                textAlign: TextAlign.center,
                style: TextStyle(color: p.muted, fontSize: 13, height: 1.4),
              ),
              AuthFooter(action: t('auth.haveAccount'), onTap: () => context.pushReplacement('/connexion')),
            ],
          ),
        ),
      ),
    );
  }
}

/// Petit drapeau du Cameroun devant l'indicatif.
class _Flag extends StatelessWidget {
  const _Flag();

  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(3),
    child: SizedBox(
      width: 24,
      height: 16,
      child: Row(
        children: [
          Expanded(child: Container(color: Palette.green)),
          Expanded(
            child: Container(
              color: Palette.red,
              alignment: Alignment.center,
              child: const Icon(Icons.star_rounded, size: 8, color: Palette.yellow),
            ),
          ),
          Expanded(child: Container(color: Palette.yellow)),
        ],
      ),
    ),
  );
}
