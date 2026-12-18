import { AbstractControl, ValidationErrors, Validators } from '@angular/forms';

export const PASSWORD_PATTERN = /^(?=.*\p{L})(?=.*\d).{10,72}$/u;
export const passwordValidators = [Validators.required, Validators.pattern(PASSWORD_PATTERN)];
export const phoneValidators = [Validators.required, Validators.pattern(/^\+?[0-9 ]{8,20}$/)];

/** « 6 99 00 11 22 » devient « +237699001122 ». */
export function normalizePhone(value: string): string {
  const digits = value.replace(/\s/g, '');
  return /^[26]\d{8}$/.test(digits) ? `+237${digits}` : digits;
}

export const samePassword = (group: AbstractControl): ValidationErrors | null =>
  group.get('password')?.value === group.get('confirmation')?.value ? null : { mismatch: true };
