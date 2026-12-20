import '../core/i18n.dart';

// Règles de saisie du site (frontend/src/app/shared/forms.ts et validateurs Angular) : mêmes limites, mêmes messages.

final _password = RegExp(r'^(?=.*\p{L})(?=.*\d).{10,72}$', unicode: true);
final _phone = RegExp(r'^\+?[0-9 ]{8,20}$');
// Validators.email d'Angular.
final _email = RegExp(
  r"^(?=.{1,254}$)(?=.{1,64}@)[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$",
);

String? required(String? value) => (value ?? '').trim().isEmpty ? t('form.required') : null;

String? requiredMax(String? value, int max) =>
    (value ?? '').trim().isEmpty ? t('form.required') : (value!.length > max ? t('error.VALIDATION_ERROR') : null);

String? email(String? value) {
  final text = (value ?? '').trim();
  if (text.isEmpty) return t('form.required');
  return _email.hasMatch(text) ? null : t('form.email');
}

String? phone(String? value) => _phone.hasMatch(value ?? '') ? null : t('form.phone');

String? password(String? value) => _password.hasMatch(value ?? '') ? null : t('form.password');

String? Function(String?) samePassword(String Function() other) =>
    (value) => (value ?? '').isEmpty ? t('form.required') : (value == other() ? null : t('form.mismatch'));

/// « 6 99 00 11 22 » devient « +237699001122 ».
String normalizePhone(String value) {
  final digits = value.replaceAll(RegExp(r'\s'), '');
  return RegExp(r'^[26]\d{8}$').hasMatch(digits) ? '+237$digits' : digits;
}
