import { Injectable, effect, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<'light' | 'dark'>(document.documentElement.dataset['theme'] === 'dark' ? 'dark' : 'light');

  constructor() {
    effect(() => {
      const theme = this.theme();
      document.documentElement.dataset['theme'] = theme;
      document.documentElement.dataset['bsTheme'] = theme; // Composants Bootstrap au même thème.
      try {
        localStorage.setItem('wakacm.theme', theme);
      } catch {
        // Le thème reste actif pour la session en cours.
      }
    });
  }

  use(theme: 'light' | 'dark'): void {
    this.theme.set(theme);
  }
}
