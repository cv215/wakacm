import { Injectable, inject } from '@angular/core';
import { Api } from './api';
import { AuthService } from './auth.service';
import { I18n } from './i18n/i18n.service';
import { Lang, Profile } from './models';
import { ThemeService } from './theme.service';

/** Langue et thème : appliqués tout de suite, puis enregistrés dans le compte s'il y en a un. */
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18n);
  private readonly theme = inject(ThemeService);

  setLanguage(language: Lang): void {
    this.i18n.use(language);
    this.persist({ language });
  }

  toggleTheme(): void {
    const theme = this.theme.theme() === 'dark' ? 'light' : 'dark';
    this.theme.use(theme);
    this.persist({ theme });
  }

  async save(changes: Partial<Profile>): Promise<void> {
    const { firstName, lastName, phone, language, theme, historyRetentionDays } = { ...this.auth.user()!, ...changes };
    this.auth.setUser(await this.api.put<Profile>('/users/me', { firstName, lastName, phone, language, theme, historyRetentionDays }));
  }

  private persist(changes: Partial<Profile>): void {
    const user = this.auth.user();
    if (!user || user.mustChangePassword) return;
    void this.save(changes).catch(() => undefined); // Le choix reste appliqué sur l'appareil.
  }
}
