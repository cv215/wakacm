import { Component, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { normalizePhone, passwordValidators, phoneValidators, samePassword } from '../shared/forms';
import { Icon } from '../shared/icon';
import { PasswordReveal } from '../shared/password-reveal';
import { PasswordStrength } from '../shared/password-strength';
import { AttemptNotice } from './attempt-notice';
import { AuthSplit } from './auth-split';

@Component({
  selector: 'app-register',
  imports: [AttemptNotice, AuthSplit, Icon, PasswordReveal, PasswordStrength, ReactiveFormsModule, RouterLink, TranslatePipe],
  template: `
    <app-auth-split class="auth" [heading]="'auth.registerTitle' | t" [text]="'auth.registerText' | t">
      <form [formGroup]="form" (ngSubmit)="submit()">
        <app-attempt-notice #notice />
        <div class="grid cols-2 names">
          <label class="field"><span>{{ 'auth.firstName' | t }}</span><span class="ctl"><app-icon name="user" [size]="19" /><input type="text" formControlName="firstName" autocomplete="given-name"></span>@if (invalid('firstName')) { <small class="error-text">{{ 'form.required' | t }}</small> }</label>
          <label class="field"><span>{{ 'auth.lastName' | t }}</span><span class="ctl"><app-icon name="user" [size]="19" /><input type="text" formControlName="lastName" autocomplete="family-name"></span>@if (invalid('lastName')) { <small class="error-text">{{ 'form.required' | t }}</small> }</label>
        </div>
        <label class="field"><span>{{ 'auth.phone' | t }}</span><span class="ctl"><app-icon name="phone" [size]="19" /><input type="tel" formControlName="phone" autocomplete="tel" placeholder="6 99 00 11 22"></span>@if (invalid('phone')) { <small class="error-text">{{ 'form.phone' | t }}</small> }</label>
        <label class="field"><span>{{ 'auth.email' | t }}</span><span class="ctl"><app-icon name="mail" [size]="19" /><input type="email" formControlName="email" autocomplete="username" placeholder="vous@exemple.cm"></span>@if (invalid('email')) { <small class="error-text">{{ 'form.email' | t }}</small> }</label>
        <div class="field">
          <label for="password">{{ 'auth.password' | t }}</label>
          <span class="ctl"><app-icon name="lock" [size]="19" /><app-password-reveal [(shown)]="shown"><input id="password" class="control" [type]="shown() ? 'text' : 'password'" formControlName="password" autocomplete="new-password" aria-describedby="password-hint"></app-password-reveal></span>
          <app-password-strength [value]="password()" />
          <small id="password-hint" [class.error-text]="invalid('password')">{{ 'form.password' | t }}</small>
        </div>
        <div class="field">
          <label for="confirmation">{{ 'auth.confirm' | t }}</label>
          <span class="ctl"><app-icon name="lock" [size]="19" /><app-password-reveal [(shown)]="shown"><input id="confirmation" class="control" [type]="shown() ? 'text' : 'password'" formControlName="confirmation" autocomplete="new-password"></app-password-reveal></span>
          @if (form.controls.confirmation.touched && form.hasError('mismatch')) { <small class="error-text">{{ 'form.mismatch' | t }}</small> }
        </div>
        <button class="btn block" [disabled]="busy() || notice.locked()">{{ 'auth.register' | t }}<app-icon name="arrow-right" /></button>
      </form>
      <p class="other"><a class="link" routerLink="/connexion">{{ 'auth.haveAccount' | t }}</a></p>
    </app-auth-split>`,
  styles: `.notice { margin: 0 0 16px; }
  .btn { margin-top: 6px; }
  .other .link { text-decoration: underline; text-underline-offset: 4px; }
  .names { gap: 0 14px; }
  `,
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notice = viewChild.required(AttemptNotice);
  protected readonly shown = signal(false);
  protected readonly password = signal('');
  protected readonly busy = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({
    firstName: ['', [Validators.required, Validators.maxLength(80)]],
    lastName: ['', [Validators.required, Validators.maxLength(80)]],
    phone: ['', phoneValidators],
    email: ['', [Validators.required, Validators.email]],
    password: ['', passwordValidators],
    confirmation: ['', Validators.required],
  }, { validators: samePassword });

  constructor() {
    this.form.controls.password.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => this.password.set(value));
  }

  invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  async submit(): Promise<void> {
    this.form.markAllAsTouched();
    const notice = this.notice();
    if (this.form.invalid || notice.locked()) return;
    const { confirmation: _, ...values } = this.form.getRawValue();
    this.busy.set(true);
    notice.clear();
    try {
      await this.auth.register({ ...values, email: values.email.trim(), phone: normalizePhone(values.phone) });
      await this.router.navigateByUrl('/planificateur');
    } catch (error) {
      notice.show(error);
    } finally {
      this.busy.set(false);
    }
  }
}
