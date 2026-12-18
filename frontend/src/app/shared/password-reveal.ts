import { Component, model } from '@angular/core';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { Icon } from './icon';

/** Entoure un champ de mot de passe d'un bouton pour afficher ou masquer la saisie. */
@Component({
  selector: 'app-password-reveal',
  imports: [Icon, TranslatePipe],
  template: `<ng-content /><button type="button" (click)="shown.set(!shown())" [attr.aria-label]="(shown() ? 'auth.hidePassword' : 'auth.showPassword') | t"><app-icon [name]="shown() ? 'eye-off' : 'eye'" /></button>`,
  styles: `
    :host { position: relative; display: block; }
    :host ::ng-deep input { padding-right: 50px; }
    button { position: absolute; right: 3px; top: 2px; display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 9px; background: none; color: var(--muted); cursor: pointer; }
    button:hover { color: var(--text); }`,
})
export class PasswordReveal {
  readonly shown = model(false);
}
