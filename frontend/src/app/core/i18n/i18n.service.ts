import { Injectable, Pipe, PipeTransform, effect, inject, signal } from '@angular/core';
import { customCategories } from '../category-registry';
import { Lang } from '../models';
import { storage } from '../storage';
import { en } from './en';
import { fr } from './fr';

export type Dictionary = Record<keyof typeof fr, string>;
export type Key = keyof typeof fr;

/** Ajouter une langue : créer son dictionnaire, puis l'inscrire ici. TypeScript signale toute clé manquante. */
const DICTIONARIES: Record<Lang, Dictionary> = { fr, en };

@Injectable({ providedIn: 'root' })
export class I18n {
  readonly lang = signal<Lang>(storage.get<Lang>('lang') === 'en' ? 'en' : 'fr');

  constructor() {
    effect(() => {
      document.documentElement.lang = this.lang();
      storage.set('lang', this.lang());
    });
  }

  use(lang: Lang): void {
    this.lang.set(lang);
  }

  t(key: Key, params: Record<string, string | number> = {}, lang = this.lang()): string {
    return DICTIONARIES[lang][key].replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match));
  }

  /** Traduit une clé construite à partir d'un code serveur ; renvoie le code si aucune traduction n'existe. */
  code(prefix: string, code: string): string {
    const key = `${prefix}.${code}`;
    if (key in fr) return this.t(key as Key);
    const custom = prefix === 'category' ? customCategories()[code] : undefined;
    return custom ? (this.lang() === 'en' ? custom.labelEn : custom.labelFr) : code;
  }

  error(code: string): string {
    const key = `error.${code}`;
    return key in fr ? this.t(key as Key) : this.t('error.INTERNAL_ERROR');
  }

  distance(meters: number): string {
    if (meters < 1000) return `${Math.round(meters / (meters > 100 ? 10 : 1)) * (meters > 100 ? 10 : 1)} m`;
    const digits = meters < 100_000 ? 1 : 0;
    return `${(meters / 1000).toLocaleString(this.lang(), { minimumFractionDigits: digits, maximumFractionDigits: digits })} km`;
  }

  duration(seconds: number): string {
    const minutes = Math.max(1, Math.round(seconds / 60));
    if (minutes < 60) return `${minutes} min`;
    const rest = minutes % 60;
    return `${Math.floor(minutes / 60)} h${rest ? ' ' + String(rest).padStart(2, '0') : ''}`;
  }

  time(date: Date | string): string {
    return new Date(date).toLocaleTimeString(this.lang(), { hour: '2-digit', minute: '2-digit' });
  }

  date(date: Date | string): string {
    return new Date(date).toLocaleDateString(this.lang(), { dateStyle: 'medium' });
  }

  dateTime(date: Date | string): string {
    return new Date(date).toLocaleString(this.lang(), { dateStyle: 'medium', timeStyle: 'short' });
  }
}

/** Impur : le texte suit immédiatement un changement de langue. */
@Pipe({ name: 't', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18n);

  transform(key: Key, params?: Record<string, string | number>): string {
    return this.i18n.t(key, params);
  }
}

@Pipe({ name: 'code', pure: false })
export class CodePipe implements PipeTransform {
  private readonly i18n = inject(I18n);

  transform(code: string, prefix: string): string {
    return this.i18n.code(prefix, code);
  }
}
