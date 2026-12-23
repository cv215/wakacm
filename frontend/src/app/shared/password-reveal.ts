import { Component, model, signal } from '@angular/core';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { Icon } from './icon';

/** Entoure un champ de mot de passe d'un bouton pour afficher ou masquer la saisie. */
@Component({
  selector: 'app-password-reveal',
  imports: [Icon, TranslatePipe],
  host: { '(keydown)': 'caps($event)', '(keyup)': 'caps($event)', '(focusout)': 'capsOn.set(false)' },
  template: `<ng-content /><button type="button" (click)="shown.set(!shown())" [attr.aria-label]="(shown() ? 'auth.hidePassword' : 'auth.showPassword') | t"><app-icon [name]="shown() ? 'eye-off' : 'eye'" /></button>
    @if (capsOn()) { <small class="caps" role="status"><app-icon name="arrow-up" [size]="14" />{{ 'auth.capsLock' | t }}</small> }`,
  styles: `
    :host { position: relative; display: block; }
    :host ::ng-deep input { padding-right: 50px; }
    button { position: absolute; right: 3px; top: 2px; display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 9px; background: none; color: var(--muted); cursor: pointer; }
    button:hover { color: var(--text); }
    .caps { display: flex; align-items: center; gap: 6px; margin-top: 6px; color: #9a6a00; font-size: 13px; font-weight: 650; }
    :host-context([data-theme='dark']) .caps { color: #fcd116; }`,
})
export class PasswordReveal {
  readonly shown = model(false);
  /** Majuscules verrouillées pendant la saisie du mot de passe. */
  protected readonly capsOn = signal(false);

  protected caps(event: KeyboardEvent): void {
    if (typeof event.getModifierState === 'function') this.capsOn.set(event.getModifierState('CapsLock'));
  }
}
