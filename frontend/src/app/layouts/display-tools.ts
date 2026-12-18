import { Component, inject } from '@angular/core';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { PreferencesService } from '../core/preferences.service';
import { ThemeService } from '../core/theme.service';
import { Icon } from '../shared/icon';

/** Choix du thème et de la langue, communs à l'en-tête et aux pages de connexion. */
@Component({
  selector: 'app-display-tools',
  imports: [Icon, TranslatePipe],
  template: `
    <button type="button" class="icon-btn" (click)="preferences.toggleTheme()" [attr.aria-label]="(theme() === 'dark' ? 'common.lightMode' : 'common.darkMode') | t">
      <app-icon [name]="theme() === 'dark' ? 'sun' : 'moon'" />
    </button>
    <div class="lang" role="group" [attr.aria-label]="'common.language' | t">
      <button type="button" lang="fr" [attr.aria-pressed]="i18n.lang() === 'fr'" aria-label="Français" (click)="preferences.setLanguage('fr')">FR</button>
      <span aria-hidden="true">/</span>
      <button type="button" lang="en" [attr.aria-pressed]="i18n.lang() === 'en'" aria-label="English" (click)="preferences.setLanguage('en')">EN</button>
    </div>`,
  styles: `
    :host { display: flex; align-items: center; gap: 8px; }
    .lang { display: flex; align-items: center; height: 44px; padding: 0 5px; border: 1px solid var(--border); border-radius: 10px; background: var(--input); color: var(--muted); }
    .lang button { border: 0; background: none; min-width: 34px; height: 40px; font-weight: 650; cursor: pointer; color: var(--muted); border-radius: 7px; }
    .lang button[aria-pressed='true'] { color: var(--primary-ink); }`,
})
export class DisplayTools {
  protected readonly i18n = inject(I18n);
  protected readonly theme = inject(ThemeService).theme;
  protected readonly preferences = inject(PreferencesService);
}
