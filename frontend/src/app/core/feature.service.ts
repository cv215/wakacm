import { Injectable, inject, signal } from '@angular/core';
import { Api } from './api';
import { FeatureCode } from './models';
import { storage } from './storage';

type Features = Partial<Record<FeatureCode, Record<string, number>>>;

/** Fonctionnalités actives, décidées par le backend. La dernière réponse sert hors connexion. */
@Injectable({ providedIn: 'root' })
export class FeatureService {
  private readonly api = inject(Api);
  private readonly active = signal<Features>(storage.get<Features>('features') ?? {});

  async load(): Promise<void> {
    try {
      const { features } = await this.api.get<{ features: Features }>('/features');
      this.active.set(features);
      storage.set('features', features);
    } catch {
      // Hors connexion : on garde la dernière configuration connue.
    }
  }

  enabled(code: FeatureCode): boolean {
    return code in this.active();
  }

  config(code: FeatureCode, key: string, fallback: number): number {
    return this.active()[code]?.[key] ?? fallback;
  }
}
