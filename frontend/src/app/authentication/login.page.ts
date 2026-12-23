import { Component, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { Icon } from '../shared/icon';
import { PasswordReveal } from '../shared/password-reveal';
import { AttemptNotice } from './attempt-notice';
import { AuthSplit } from './auth-split';

@Component({
  selector: 'app-login',
  imports: [AttemptNotice, AuthSplit, FormsModule, Icon, PasswordReveal, RouterLink, TranslatePipe],
  template: `
    <app-auth-split icon="lock" [heading]="'auth.loginTitle' | t" [text]="'auth.loginText' | t">
      <form (ngSubmit)="submit()">
        @if (incomplete()) { <p class="notice bad" role="alert"><app-icon name="alert" />{{ 'form.required' | t }}</p> }
        <app-attempt-notice #notice />
        @if (waking()) { <p class="notice" role="status"><app-icon name="clock" />{{ 'auth.waking' | t }}</p> }
        <label class="field"><span>{{ 'auth.email' | t }}</span><span class="ctl"><app-icon name="mail" [size]="19" /><input type="email" name="email" [(ngModel)]="email" (ngModelChange)="notice.clear()" autocomplete="username" placeholder="vous@exemple.cm" required></span></label>
        <div class="field">
          <label for="password">{{ 'auth.password' | t }}</label>
          <span class="ctl"><app-icon name="lock" [size]="19" /><app-password-reveal [(shown)]="shown"><input id="password" class="control" [type]="shown() ? 'text' : 'password'" name="password" [(ngModel)]="password" autocomplete="current-password" required></app-password-reveal></span>
        </div>
        <a class="forgot" routerLink="/mot-de-passe-oublie" [state]="{ email }">{{ 'auth.forgot' | t }}</a>
        <button class="btn block" [disabled]="busy() || notice.locked()">{{ 'auth.login' | t }}<app-icon name="arrow-right" /></button>
      </form>
      <p class="other muted">{{ 'auth.noAccount' | t }}<a class="link" routerLink="/inscription">{{ 'auth.createAccount' | t }}</a></p>
    </app-auth-split>`,
  styles: `.notice { margin: 0 0 16px; } .btn { margin-top: 6px; } .other .link { text-decoration: underline; text-underline-offset: 4px; } .forgot { display: block; width: fit-content; margin: -6px 0 6px auto; padding: 4px 0; font-size: 14px; font-weight: 650; text-decoration: none; } .forgot:hover { text-decoration: underline; }`,
})
export class LoginPage {
  readonly retour = input<string>();
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notice = viewChild.required(AttemptNotice);
  protected email = '';
  protected password = '';
  protected readonly shown = signal(false);
  protected readonly busy = signal(false);
  protected readonly incomplete = signal(false);
  /** Réponse lente : le serveur se réveille (hébergement gratuit mis en veille). */
  protected readonly waking = signal(false);

  async submit(): Promise<void> {
    const notice = this.notice();
    if (notice.locked()) return;
    notice.clear();
    this.incomplete.set(!this.email || !this.password);
    if (this.incomplete()) return;
    this.busy.set(true);
    const slow = setTimeout(() => this.waking.set(true), 4000);
    try {
      await this.auth.login(this.email.trim(), this.password);
      // Seules les adresses internes sont acceptées : pas de redirection vers un autre site.
      const target = /^\/(?!\/)/.test(this.retour() ?? '') ? this.retour()! : '/planificateur';
      await this.router.navigateByUrl(this.auth.user()!.mustChangePassword ? '/nouveau-mot-de-passe' : target);
    } catch (error) {
      notice.show(error);
    } finally {
      clearTimeout(slow);
      this.waking.set(false);
      this.busy.set(false);
    }
  }
}
