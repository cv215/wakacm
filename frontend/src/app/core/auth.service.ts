import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api, ApiError } from './api';
import { FeatureService } from './feature.service';
import { I18n } from './i18n/i18n.service';
import { Profile, TokenResponse } from './models';
import { account, storage } from './storage';
import { ThemeService } from './theme.service';

/** Le jeton d'accès reste en mémoire ; le jeton de rafraîchissement est un cookie HttpOnly invisible ici. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18n);
  private readonly theme = inject(ThemeService);
  private readonly features = inject(FeatureService);
  private refreshing: Promise<boolean> | null = null;

  accessToken: string | null = null;
  readonly user = signal<Profile | null>(null);
  readonly isStaff = computed(() => ['ADMIN', 'SUPER_ADMIN'].includes(this.user()?.role ?? ''));

  can(permission: string): boolean {
    return this.user()?.permissions.includes(permission) ?? false;
  }

  /** Rétablit la session au démarrage. Hors connexion, le dernier profil connu permet d'ouvrir les cartes locales. */
  async restore(): Promise<void> {
    // Anciennes données enregistrées sans compte associé.
    for (const key of ['user', 'routes', 'pendingFinish']) storage.remove(key);
    const cached = account.id ? storage.get<Profile>(account.key('user')) : null;
    // L'appli s'affiche tout de suite avec le dernier profil et les derniers réglages connus : on n'attend pas le
    // serveur, qui peut mettre longtemps à se réveiller sur un hébergement gratuit. La vérification suit en fond.
    if (cached) {
      this.user.set(cached);
      this.refresh()
        .then((valid) => {
          if (!valid) this.clear();
        })
        .catch(() => undefined); // Hors connexion : le profil connu reste utilisable.
    }
    void this.features.load();
  }

  async login(email: string, password: string): Promise<void> {
    await this.accept(await this.api.post<TokenResponse>('/auth/login', { email, password }));
  }

  async register(form: Record<string, string>): Promise<void> {
    await this.accept(await this.api.post<TokenResponse>('/auth/register', { ...form, language: this.i18n.lang() }));
  }

  /** Vrai si la session est valide, faux si elle a expiré. Une panne réseau lève une erreur. */
  refresh(): Promise<boolean> {
    this.refreshing ??= this.doRefresh().finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  async logout(): Promise<void> {
    try {
      await this.api.post('/auth/logout', { accountId: account.id });
    } finally {
      this.clear();
      await this.features.load();
      await this.router.navigateByUrl('/');
    }
  }

  /** Libère cette fenêtre pour un autre compte, sans fermer la session du compte actuel dans les autres fenêtres. */
  switchAccount(): void {
    account.use(0);
    location.assign('/connexion'); // Rechargement complet : rien du compte précédent ne reste en mémoire.
  }

  async sessionLost(): Promise<void> {
    this.clear();
    await this.router.navigateByUrl('/connexion');
  }

  setUser(user: Profile): void {
    account.use(user.id);
    this.user.set(user);
    storage.set(account.key('user'), user);
    this.i18n.use(user.language);
    this.theme.use(user.theme);
  }

  clear(): void {
    this.accessToken = null;
    this.user.set(null);
    // Les trajets enregistrés appartiennent au compte : ils ne restent pas sur un appareil partagé.
    for (const key of ['user', 'routes', 'pendingFinish']) storage.remove(account.key(key));
    account.use(0);
  }

  private async doRefresh(): Promise<boolean> {
    const accountId = account.id;
    if (!accountId) return false;
    try {
      const response = await this.api.post<TokenResponse>('/auth/refresh', { accountId });
      this.accessToken = response.accessToken;
      this.setUser(response.user);
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return false;
      throw error;
    }
  }

  private async accept(response: TokenResponse): Promise<void> {
    this.accessToken = response.accessToken;
    this.setUser(response.user);
    await this.features.load();
  }
}
