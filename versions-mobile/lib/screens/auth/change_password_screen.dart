import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api.dart';
import '../../core/i18n.dart';
import '../../core/session.dart';
import '../../ui/forms.dart' as rules;
import '../../ui/widgets.dart';
import 'auth_scaffold.dart';

/// Choix du mot de passe à la première connexion (`change-password.page.ts`), et changement depuis le profil
/// (`change-password.form.ts`) : mot de passe actuel, nouveau, confirmation.
class ChangePasswordForm extends StatefulWidget {
  const ChangePasswordForm({super.key, this.onDone});

  final VoidCallback? onDone;

  @override
  State<ChangePasswordForm> createState() => _ChangePasswordFormState();
}

class _ChangePasswordFormState extends State<ChangePasswordForm> {
  final _form = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _password = TextEditingController();
  final _confirmation = TextEditingController();
  final _shown = ValueNotifier(false);
  bool _busy = false;

  @override
  void dispose() {
    for (final c in [_current, _password, _confirmation]) {
      c.dispose();
    }
    _shown.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    try {
      await Api.instance.put<void>('/users/me/password', {
        'currentPassword': _current.text,
        'newPassword': _password.text,
      });
      final session = Session.instance;
      await session.setUser(session.user!.copyWith({'mustChangePassword': false}));
      _form.currentState!.reset();
      for (final c in [_current, _password, _confirmation]) {
        c.clear();
      }
      Toasts.success(t('auth.passwordChanged'));
      widget.onDone?.call();
    } catch (error) {
      Toasts.error(error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Form(
    key: _form,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Field(
          label: t('auth.currentPassword'),
          child: PasswordInput(
            controller: _current,
            shown: _shown,
            autofill: AutofillHints.password,
            validator: rules.required,
          ),
        ),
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
            onSubmitted: (_) => _submit(),
          ),
        ),
        BusyButton(label: t('auth.changePassword'), busy: _busy, onPressed: _submit),
      ],
    ),
  );
}

class ChangePasswordScreen extends StatelessWidget {
  const ChangePasswordScreen({super.key});

  @override
  Widget build(BuildContext context) => AuthScaffold(
    heading: t('auth.firstLoginTitle'),
    text: t('auth.firstLoginText'),
    icon: Icons.lock_reset_rounded,
    back: null,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ChangePasswordForm(onDone: () => context.go('/planificateur')),
        const SizedBox(height: 12),
        TextButton(onPressed: Session.instance.logout, child: Text(t('auth.logout'))),
      ],
    ),
  );
}
