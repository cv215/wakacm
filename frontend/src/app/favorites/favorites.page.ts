import { Component, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { Favorite, Place } from '../core/models';
import { fullName } from '../core/place-names';
import { ToastService } from '../core/toast.service';
import { PlaceSearch } from '../map/place-search';
import { Icon } from '../shared/icon';
import { FavoriteList } from './favorite-list';

@Component({
  selector: 'app-favorites',
  imports: [FavoriteList, Icon, PlaceSearch, TranslatePipe],
  template: `
    <div class="page narrow">
      <div class="page-head"><div><h1>{{ 'nav.favorites' | t }}</h1><p>{{ 'favorites.text' | t }}</p></div></div>
      <section class="card add"><app-place-search class="grow" [label]="'favorites.search' | t" [placeholder]="'planner.destinationPlaceholder' | t" [(value)]="place" />
        <button type="button" class="btn" [disabled]="!place()" (click)="add()"><app-icon name="plus" [size]="18" />{{ 'common.add' | t }}</button></section>
      @if (items(); as list) {
        @if (list.length) { <app-favorite-list [items]="list" [removable]="true" (removed)="remove($event)" /> }
        @else { <div class="empty"><app-icon name="heart" [size]="36" /><h2>{{ 'favorites.emptyTitle' | t }}</h2><p>{{ 'favorites.empty' | t }}</p></div> }
      }
    </div>`,
  styles: `.add { display: flex; gap: 12px; align-items: flex-end; margin-bottom: 18px; } @media (max-width: 640px) { .add { display: grid; } }`,
})
export class FavoritesPage {
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly i18n = inject(I18n);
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
