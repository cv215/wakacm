import { Injectable, computed, inject, signal } from '@angular/core';
import { Api } from './api';
import { customCategories } from './category-registry';
import { LANDMARK_CATEGORIES, PlaceCategory } from './models';
import { storage } from './storage';

/** Catégories proposées quand on renseigne un lieu ; la dernière liste reçue sert hors connexion. */
@Injectable({ providedIn: 'root' })
export class PlaceCategories {
  private readonly api = inject(Api);
  private readonly all = signal<PlaceCategory[]>(storage.get<PlaceCategory[]>('categories') ?? []);
  private loaded = 0;
  /** Codes actifs, dans l'ordre du serveur ; à défaut, la liste intégrée. */
  readonly codes = computed(() => (this.all().length ? this.all().map((c) => c.code) : [...LANDMARK_CATEGORIES]));

  constructor() {
    this.remember(this.all());
  }

  /** Recharge au plus une fois par minute : une catégorie ajoutée apparaît vite, sans appels inutiles. */
  async load(force = false): Promise<void> {
    if (!force && Date.now() - this.loaded < 60_000) return;
    try {
      const list = await this.api.get<PlaceCategory[]>('/landmark-categories');
      this.loaded = Date.now();
      this.all.set(list);
      storage.set('categories', list);
      this.remember(list);
    } catch {
      // Hors connexion : la dernière liste connue reste proposée.
    }
  }

  /** Les catégories retirées restent nommées correctement sur les lieux qui les portent déjà. */
  remember(list: PlaceCategory[]): void {
    const custom = Object.fromEntries(list.filter((c) => c.custom).map((c) => [c.code, { labelFr: c.labelFr, labelEn: c.labelEn, icon: c.icon }]));
    customCategories.update((known) => ({ ...known, ...custom }));
  }
}
