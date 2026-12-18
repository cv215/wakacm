import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, ApiError } from '../core/api';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { ToastService } from '../core/toast.service';
import { passwordValidators, samePassword } from '../shared/forms';
import { Icon } from '../shared/icon';
import { PasswordReveal } from '../shared/password-reveal';
import { AuthSplit } from './auth-split';

const RESEND_DELAY_S = 60;
type Step = 'email' | 'code' | 'password';

/** Mot de passe oublié : un code à 6 chiffres reçu par e-mail, puis le nouveau mot de passe. */
@Component({
  selector: 'app-forgot-password',
  imports: [AuthSplit, Icon, PasswordReveal, ReactiveFormsModule, RouterLink, TranslatePipe],
  template: `
    <app-auth-split [icon]="step() === 'email' ? 'key' : step() === 'code' ? 'mail' : 'lock'" [heading]="heading() | t" [text]="text() | t: { email: email.value }">
      <ol class="progress" [attr.aria-label]="'auth.codeProgress' | t">@for (item of steps; track item; let i = $index) { <li [class.done]="index() > i" [class.now]="index() === i"></li> }</ol>
      @if (error()) {
        <p class="notice bad" role="alert"><app-icon name="alert" /><span>{{ error() }}</span></p>
      }
      @switch (step()) {
        @case ('email') {
          <form [formGroup]="emailForm" (ngSubmit)="submitEmail()">
            <label class="field"><span>{{ 'auth.email' | t }}</span>
              <input type="email" formControlName="email" autocomplete="username" inputmode="email" placeholder="vous@exemple.cm" [attr.aria-invalid]="email.touched && email.invalid">
              @if (email.touched && email.invalid) { <small class="error-text">{{ 'form.email' | t }}</small> }
            </label>
            <button class="btn block" [disabled]="busy()">{{ (busy() ? 'auth.sending' : 'auth.sendCode') | t }}<app-icon name="send" /></button>
          </form>
        }
        @case ('code') {
          <form (ngSubmit)="submitCode()">
            <label class="field"><span>{{ 'auth.code' | t }}</span>
              <input #codeField class="code num" type="text" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" [value]="code()" (input)="typeCode($any($event.target).value)" [attr.aria-invalid]="!!error()">
            </label>
            <button class="btn block" [disabled]="busy() || code().length !== 6">{{ (busy() ? 'auth.checking' : 'auth.checkCode') | t }}<app-icon name="arrow-right" /></button>
          </form>
          <p class="muted small-text spam">{{ 'auth.codeSpam' | t }}</p>
          <button type="button" class="btn ghost block" [disabled]="busy() || wait() > 0" (click)="send()">{{ wait() > 0 ? ('auth.resendCodeIn' | t: { n: wait() }) : ('auth.resendCode' | t) }}</button>
          <button type="button" class="link wide" (click)="restart()">{{ 'auth.otherEmail' | t }}</button>
        }
        @case ('password') {
          <form [formGroup]="passwordForm" (ngSubmit)="submitPassword()">
            <div class="field">
              <label for="password">{{ 'auth.newPassword' | t }}</label>
              <app-password-reveal [(shown)]="shown"><input id="password" class="control" [type]="shown() ? 'text' : 'password'" formControlName="password" autocomplete="new-password" aria-describedby="password-hint"></app-password-reveal>
              <small id="password-hint" [class.error-text]="passwordForm.controls.password.touched && passwordForm.controls.password.invalid">{{ 'form.password' | t }}</small>
            </div>
            <div class="field">
              <label for="confirmation">{{ 'auth.confirm' | t }}</label>
              <app-password-reveal [(shown)]="shown"><input id="confirmation" class="control" [type]="shown() ? 'text' : 'password'" formControlName="confirmation" autocomplete="new-password"></app-password-reveal>
              @if (passwordForm.controls.confirmation.touched && passwordForm.hasError('mismatch')) { <small class="error-text">{{ 'form.mismatch' | t }}</small> }
            </div>
            <button class="btn block" [disabled]="busy()">{{ 'auth.savePassword' | t }}<app-icon name="check" /></button>
          </form>
        }
      }
      <p class="other"><a class="link" routerLink="/connexion"><app-icon name="arrow-left" [size]="17" />{{ 'auth.backToLogin' | t }}</a></p>
    </app-auth-split>`,
  styles: `
    .progress { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 0 0 20px; padding: 0; list-style: none; }
    .progress li { height: 5px; border-radius: 3px; background: var(--border); transition: background .25s; }
    .progress li.done, .progress li.now { background: var(--primary); }
    .notice { margin: 0 0 16px; } .btn { margin-top: 6px; }
    .code { font-size: 28px; font-weight: 750; letter-spacing: .45em; text-align: center; padding-left: .45em; }
    .spam { margin: 16px 0 4px; }
    .wide { width: 100%; margin-top: 6px; }
    .other { margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--border); text-align: center; }`,
})
export class ForgotPasswordPage {
  private readonly api = inject(Api);
  private readonly i18n = inject(I18n);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  private readonly codeField = viewChild<ElementRef<HTMLInputElement>>('codeField');
  protected readonly steps: Step[] = ['email', 'code', 'password'];
  protected readonly step = signal<Step>('email');
  protected readonly index = () => this.steps.indexOf(this.step());
  /** L'adresse déjà saisie sur la page de connexion n'est pas redemandée. */
  protected readonly email = new FormControl(String((history.state as { email?: string } | null)?.email ?? ''), { nonNullable: true, validators: [Validators.required, Validators.email] });
  protected readonly emailForm = new FormGroup({ email: this.email });
  protected readonly passwordForm = inject(NonNullableFormBuilder).group(
    { password: ['', passwordValidators], confirmation: ['', Validators.required] }, { validators: samePassword });
  protected readonly code = signal('');
  protected readonly busy = signal(false);
  protected readonly shown = signal(false);
  protected readonly error = signal('');
  protected readonly wait = signal(0);
  protected readonly heading = () => ({ email: 'auth.forgotTitle', code: 'auth.codeTitle', password: 'auth.resetTitle' } as const)[this.step()];
  protected readonly text = () => ({ email: 'auth.forgotText', code: 'auth.codeText', password: 'auth.resetText' } as const)[this.step()];

  constructor() {
    const timer = setInterval(() => this.wait.update((seconds) => Math.max(0, seconds - 1)), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  async submitEmail(): Promise<void> {
    this.email.setValue(this.email.value.trim());
    this.email.markAsTouched();
    if (this.email.valid) await this.send();
  }

  async send(): Promise<void> {
    await this.run(async () => {
      await this.api.post('/auth/forgot-password', { email: this.email.value });
      this.code.set('');
      this.step.set('code');
      this.wait.set(RESEND_DELAY_S);
      setTimeout(() => this.codeField()?.nativeElement.focus());
    });
  }

  /** Le code collé ou dicté peut contenir des espaces ; il est vérifié dès le sixième chiffre. */
  typeCode(value: string): void {
    const digits = value.replace(/\D/g, '').slice(0, 6);
    this.code.set(digits);
    const field = this.codeField()?.nativeElement;
    if (field && field.value !== digits) field.value = digits;
    if (digits.length === 6 && !this.busy()) void this.submitCode();
  }

  async submitCode(): Promise<void> {
    if (this.code().length !== 6) return;
    await this.run(async () => {
      await this.api.post('/auth/verify-reset-code', { email: this.email.value, code: this.code() });
      this.step.set('password');
    });
  }

  async submitPassword(): Promise<void> {
    this.passwordForm.markAllAsTouched();
    if (this.passwordForm.invalid) return;
    await this.run(async () => {
      await this.api.post('/auth/reset-password', { email: this.email.value, code: this.code(), password: this.passwordForm.getRawValue().password });
      this.toasts.success(this.i18n.t('auth.resetDone'));
      await this.router.navigateByUrl('/connexion', { state: { email: this.email.value } });
    });
  }

  restart(): void {
    this.step.set('email');
    this.error.set('');
    this.code.set('');
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await action();
    } catch (error) {
      const { code } = ApiError.from(error);
      this.error.set(this.i18n.error(code));
      if (code === 'RESET_CODE_EXPIRED') {
        // Code usé ou périmé : on en redemande un, et le mot de passe déjà saisi n'est pas perdu.
        this.step.set('code');
        this.code.set('');
        this.wait.set(0);
      } else if (code === 'RESET_CODE_INVALID') {
        this.code.set('');
        setTimeout(() => this.codeField()?.nativeElement.focus());
      }
    } finally {
      this.busy.set(false);
    }
  }
}
