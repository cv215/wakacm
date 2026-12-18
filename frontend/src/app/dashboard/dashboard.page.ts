import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { AuthService } from '../core/auth.service';
import { FeatureService } from '../core/feature.service';
import { CodePipe, I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { Favorite, Page, Trip } from '../core/models';
import { NotificationStore } from '../notifications/notification.store';
import { FavoriteList } from '../favorites/favorite-list';
import { Icon, MODE_ICONS } from '../shared/icon';

@Component({
  selector: 'app-dashboard',
  imports: [CodePipe, FavoriteList, Icon, RouterLink, TranslatePipe],
  template: `
    <div class="page">
      <div class="page-head"><div><h1>{{ 'dashboard.hello' | t: { name: auth.user()!.firstName } }}</h1><p>{{ 'dashboard.text' | t }}</p></div>
        <a class="btn" routerLink="/planificateur"><app-icon name="send" [size]="18" />{{ 'dashboard.newTrip' | t }}</a></div>
      <div class="grid cols-2">
        @if (features.enabled('HISTORY')) {
          <section class="card"><div class="row between"><h2>{{ 'dashboard.recent' | t }}</h2><a class="link" routerLink="/historique">{{ 'common.seeAll' | t }}</a></div>
            @for (trip of trips(); track trip.id) {
              <div class="trip"><app-icon [name]="icons[trip.mode]" /><div class="grow"><strong class="clip">{{ trip.destination }}</strong><p class="muted small-text">{{ i18n.dateTime(trip.startedAt) }} · {{ i18n.distance(trip.distanceM) }}</p></div><span class="badge">{{ trip.status | code: 'tripStatus' }}</span></div>
            } @empty { <p class="muted none">{{ 'history.empty' | t }}</p> }
          </section>
        }
        @if (features.enabled('FAVORITES')) {
          <section class="card"><div class="row between"><h2>{{ 'nav.favorites' | t }}</h2><a class="link" routerLink="/favoris">{{ 'common.seeAll' | t }}</a></div>
            @if (favorites().length) { <app-favorite-list [items]="favorites()" /> } @else { <p class="muted none">{{ 'favorites.empty' | t }}</p> }
          </section>
        }
      </div>
      @if (features.enabled('NOTIFICATIONS') && notifications.unread()) {
        <a class="notice mt" routerLink="/notifications"><app-icon name="bell" />{{ 'dashboard.unread' | t: { n: notifications.unread() } }}</a>
      }
    </div>`,
  styles: `.trip { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-top: 1px solid var(--border); } .trip app-icon { color: var(--primary-ink); } .trip .clip { display: block; } .none { padding: 14px 0; } a.notice { text-decoration: none; color: var(--text); }`,
})
export class DashboardPage {
  protected readonly auth = inject(AuthService);
  protected readonly features = inject(FeatureService);
  protected readonly notifications = inject(NotificationStore);
  protected readonly i18n = inject(I18n);
  private readonly api = inject(Api);
  protected readonly icons = MODE_ICONS;
  protected readonly trips = signal<Trip[]>([]);
  protected readonly favorites = signal<Favorite[]>([]);

  constructor() {
    if (this.features.enabled('HISTORY')) this.api.get<Page<Trip>>('/trips/history', { size: 4 }).then((p) => this.trips.set(p.items), () => undefined);
    if (this.features.enabled('FAVORITES')) this.api.get<Favorite[]>('/favorites').then((list) => this.favorites.set(list.slice(0, 4)), () => undefined);
  }
}
