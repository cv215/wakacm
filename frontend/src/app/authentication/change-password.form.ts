import { Component, inject, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Api } from '../core/api';
import { AuthService } from '../core/auth.service';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { ToastService } from '../core/toast.service';
import { passwordValidators, samePassword } from '../shared/forms';

@Component({
  selector: 'app-change-password-form',
  imports: [ReactiveFormsModule, TranslatePipe],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()">
      <label class="field"><span>{{ 'auth.currentPassword' | t }}</span><input type="password" formControlName="current" autocomplete="current-password"></label>
      <label class="field"><span>{{ 'auth.newPassword' | t }}</span><input type="password" formControlName="password" autocomplete="new-password"><small [class.error-text]="form.controls.password.touched && form.controls.password.invalid">{{ 'form.password' | t }}</small></label>
      <label class="field"><span>{{ 'auth.confirm' | t }}</span><input type="password" formControlName="confirmation" autocomplete="new-password">@if (form.controls.confirmation.touched && form.hasError('mismatch')) { <small class="error-text">{{ 'form.mismatch' | t }}</small> }</label>
      <button class="btn" [disabled]="busy()">{{ 'auth.changePassword' | t }}</button>
    </form>`,
})
export class ChangePasswordForm {
  readonly done = output<void>();
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);
  private readonly toasts = inject(ToastService);
  private readonly i18n = inject(I18n);
  protected readonly busy = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group(
    { current: ['', Validators.required], password: ['', passwordValidators], confirmation: ['', Validators.required] }, { validators: samePassword });

  async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const { current, password } = this.form.getRawValue();
    this.busy.set(true);
    try {
      await this.api.put('/users/me/password', { currentPassword: current, newPassword: password });
      this.auth.setUser({ ...this.auth.user()!, mustChangePassword: false });
      this.form.reset();
      this.toasts.success(this.i18n.t('auth.passwordChanged'));
      this.done.emit();
    } catch (error) {
      this.toasts.error(error);
    } finally {
      this.busy.set(false);
    }
  }
}
