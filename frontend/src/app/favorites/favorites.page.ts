import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { categoryLabel } from '../core/categories';
import { FeatureService } from '../core/feature.service';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { Favorite, NEARBY_CATEGORIES, Place } from '../core/models';
import { fullName } from '../core/place-names';
import { ToastService } from '../core/toast.service';
import { PlaceSearch } from '../map/place-search';
import { Icon, categoryIcon } from '../shared/icon';
import { FavoriteList } from './favorite-list';

@Component({
  selector: 'app-favorites',
  imports: [FavoriteList, Icon, PlaceSearch, RouterLink, TranslatePipe],
  template: `
    <div class="page narrow">
      <div class="page-head"><div><h1>{{ 'nav.favorites' | t }}</h1><p>{{ 'favorites.text' | t }}</p></div></div>
      <section class="card add"><app-place-search class="grow" [label]="'favorites.search' | t" [placeholder]="'planner.destinationPlaceholder' | t" [(value)]="place" />
        <button type="button" class="btn" [disabled]="!place()" (click)="add()"><app-icon name="plus" [size]="18" />{{ 'common.add' | t }}</button></section>
      @if (items(); as list) {
        @if (list.length) { <app-favorite-list [items]="list" [removable]="true" (removed)="remove($event)" /> }
        @else { <div class="empty"><app-icon name="heart" [size]="36" /><h2>{{ 'favorites.emptyTitle' | t }}</h2><p>{{ 'favorites.empty' | t }}</p></div> }
      }
      @if (features.enabled('NEARBY')) {
        <h2 class="useful-title">{{ 'favorites.usefulPlaces' | t }}</h2>
        <div class="useful">
          @for (item of categories; track item) {
            <a class="card useful-tile" routerLink="/a-proximite" [queryParams]="{ categorie: item }"><span class="tile-icon"><app-icon [name]="icon(item)" [size]="22" /></span>{{ label(item) }}</a>
          }
        </div>
      }
    </div>`,
  styles: `
    .add { display: flex; gap: 12px; align-items: flex-end; margin-bottom: 18px; } @media (max-width: 640px) { .add { display: grid; } }
    .useful-title { font-size: 18px; margin: 26px 0 12px; }
    .useful { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; }
    .useful-tile { width: auto; height: auto; display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 16px 8px; text-align: center; font-weight: 650; color: inherit; text-decoration: none; }
    .useful-tile:hover { border-color: var(--primary); transform: translateY(-2px); box-shadow: var(--bs-box-shadow-sm); }
    .useful-tile { transition: transform .15s, border-color .15s, box-shadow .15s; }
    .tile-icon { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 14px; background: var(--primary-soft); color: var(--primary-ink); }`,
})
export class FavoritesPage {
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly i18n = inject(I18n);
  protected readonly features = inject(FeatureService);
  protected readonly categories = NEARBY_CATEGORIES;
  protected readonly icon = categoryIcon;
  protected readonly label = (category: string): string => categoryLabel(this.i18n, category);
  protected readonly items = signal<Favorite[] | null>(null);
  protected readonly place = signal<Place | null>(null);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    try {
      this.items.set(await this.api.get<Favorite[]>('/favorites'));
    } catch (error) {
      this.toasts.error(error);
    }
  }

  async add(): Promise<void> {
    const place = this.place()!;
    try {
      await this.api.post('/favorites', { label: fullName(place), detail: place.detail?.slice(0, 255), lat: place.lat, lon: place.lon });
      this.toasts.success(this.i18n.t('favorites.added'));
      await this.load();
    } catch (error) {
      this.toasts.error(error);
    }
  }

  async remove(item: Favorite): Promise<void> {
    try {
      await this.api.delete(`/favorites/${item.id}`);
      this.items.update((list) => list!.filter((other) => other.id !== item.id));
    } catch (error) {
      this.toasts.error(error);
    }
  }
}
