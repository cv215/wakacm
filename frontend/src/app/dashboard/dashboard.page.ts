import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { AuthService } from '../core/auth.service';
import { FeatureService } from '../core/feature.service';
import { CodePipe, I18n, Key, TranslatePipe } from '../core/i18n/i18n.service';
import { Favorite, Page, Trip } from '../core/models';
import { NotificationStore } from '../notifications/notification.store';
import { FavoriteList } from '../favorites/favorite-list';
import { Icon, IconName, MODE_ICONS } from '../shared/icon';

@Component({
  selector: 'app-dashboard',
  imports: [CodePipe, FavoriteList, Icon, RouterLink, TranslatePipe],
  template: `
    <div class="page">
      <section class="hero">
        <div><p class="date">{{ today }}</p><h1>{{ 'dashboard.hello' | t: { name: auth.user()!.firstName } }}</h1><p class="sub">{{ 'dashboard.text' | t }}</p></div>
        <a class="btn btn-warning btn-lg go" routerLink="/planificateur"><app-icon name="send" [size]="18" />{{ 'dashboard.newTrip' | t }}</a>
      </section>
      @if (features.enabled('NOTIFICATIONS') && notifications.unread()) {
        <a class="alert alert-success d-flex align-items-center gap-2 unread" routerLink="/notifications"><app-icon name="bell" />{{ 'dashboard.unread' | t: { n: notifications.unread() } }}<app-icon class="ms-auto" name="chevron" [size]="16" /></a>
      }
      <h2 class="section-title">{{ 'dashboard.quick' | t }}</h2>
      <div class="row g-3 quick">
        @for (q of quick(); track q.path + (q.category ?? '')) {
          <div class="col-6 col-md-4 col-xl"><a class="card shortcut h-100" [routerLink]="q.path" [queryParams]="q.category ? { categorie: q.category } : {}">
            <span class="ico" [attr.data-tone]="q.tone"><app-icon [name]="q.icon" [size]="22" /></span><span class="label">{{ q.label | t }}</span><app-icon class="arrow" name="chevron" [size]="16" /></a></div>
        }
      </div>
      <div class="row g-3 mt-1">
        @if (features.enabled('HISTORY')) {
          <div class="col-12 col-lg-6"><section class="card h-100"><div class="hrow between"><h2>{{ 'dashboard.recent' | t }}</h2><a class="link" routerLink="/historique">{{ 'common.seeAll' | t }}</a></div>
            @for (trip of trips(); track trip.id) {
              <div class="trip"><span class="ico"><app-icon [name]="icons[trip.mode]" [size]="18" /></span><div class="grow"><strong class="clip">{{ trip.destination }}</strong><p class="muted small-text">{{ i18n.dateTime(trip.startedAt) }} · {{ i18n.distance(trip.distanceM) }}</p></div><span class="badge rounded-pill text-bg-light border">{{ trip.status | code: 'tripStatus' }}</span></div>
            } @empty { <div class="none"><app-icon name="route" [size]="26" /><p class="muted mb-0">{{ 'history.empty' | t }}</p></div> }
          </section></div>
        }
        @if (features.enabled('FAVORITES')) {
          <div class="col-12 col-lg-6"><section class="card h-100"><div class="hrow between"><h2>{{ 'nav.favorites' | t }}</h2><a class="link" routerLink="/favoris">{{ 'common.seeAll' | t }}</a></div>
            @if (favorites().length) { <app-favorite-list [items]="favorites()" /> }
            @else { <div class="none"><app-icon name="heart" [size]="26" /><p class="muted mb-0">{{ 'favorites.empty' | t }}</p><a class="btn btn-sm btn-outline-primary mt-2" routerLink="/favoris"><app-icon name="plus" [size]="15" />{{ 'common.add' | t }}</a></div> }
          </section></div>
        }
      </div>
    </div>`,
  styles: `
    .hero { position: relative; overflow: hidden; display: flex; align-items: flex-end; justify-content: space-between; gap: 18px; flex-wrap: wrap; margin-bottom: 18px; padding: 26px 28px; border-radius: var(--bs-border-radius-lg); color: #fff;
      background: linear-gradient(135deg, #006a52, #007a5e 60%, #008f6e); box-shadow: var(--bs-box-shadow-sm); }
    .hero::before { content: ''; position: absolute; inset: 0 0 auto; height: 4px; background: linear-gradient(90deg, #007a5e 0 33.3%, #ce1126 33.3% 66.6%, #fcd116 66.6%); }
    .hero::after { content: ''; position: absolute; right: -50px; bottom: -70px; width: 230px; height: 230px; border-radius: 50%; border: 30px solid rgb(255 255 255 / .06); pointer-events: none; }
    .hero > * { position: relative; z-index: 1; }
    .date { margin: 0; font-size: 12.5px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: rgb(255 255 255 / .72); }
    .hero h1 { margin: 4px 0 6px; color: #fff; font-size: clamp(24px, 3vw, 32px); }
    .sub { margin: 0; color: rgb(255 255 255 / .88); }
    .go { display: inline-flex; align-items: center; gap: 8px; font-weight: 700; }
    .unread { text-decoration: none; margin-bottom: 18px; }
    .section-title { font-size: 17px; margin: 0 0 12px; }
    .shortcut { display: flex; align-items: center; gap: 12px; padding: 16px; color: var(--text); text-decoration: none; font-weight: 600; transition: transform .15s, box-shadow .15s, border-color .15s; }
    .shortcut:hover { transform: translateY(-3px); border-color: var(--primary); box-shadow: var(--bs-box-shadow) !important; }
    .shortcut .label { flex: 1; min-width: 0; }
    .shortcut .arrow { color: var(--muted); transition: transform .15s; } .shortcut:hover .arrow { transform: translateX(3px); color: var(--primary); }
    .ico { display: grid; place-items: center; width: 42px; height: 42px; flex: none; border-radius: var(--bs-border-radius-lg); background: var(--bs-success-bg-subtle); color: var(--bs-success-text-emphasis); }
    .ico[data-tone='blue'] { background: var(--bs-info-bg-subtle); color: var(--bs-info-text-emphasis); }
    .ico[data-tone='amber'] { background: var(--bs-warning-bg-subtle); color: var(--bs-warning-text-emphasis); }
    .ico[data-tone='red'] { background: var(--bs-danger-bg-subtle); color: var(--bs-danger-text-emphasis); }
    .trip { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-top: 1px solid var(--border); } .trip .ico { width: 36px; height: 36px; } .trip .clip { display: block; }
    .none { display: grid; justify-items: center; gap: 8px; padding: 22px 8px; text-align: center; color: var(--primary); }
    @media (max-width: 640px) {
      .hero { padding: 20px; } .go { width: 100%; justify-content: center; }
      .shortcut { flex-direction: column; align-items: flex-start; gap: 10px; padding: 14px; } .shortcut .arrow { display: none; }
    }`,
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
  protected readonly today = new Date().toLocaleDateString(this.i18n.lang(), { weekday: 'long', day: 'numeric', month: 'long' });
  /** Raccourcis vers les services ouverts par le superadmin, dont les domiciles autour de soi. */
  protected readonly quick = computed(() => {
    const on = (code: Parameters<FeatureService['enabled']>[0]): boolean => this.features.enabled(code);
    const all: { path: string; label: Key; icon: IconName; tone: string; category?: string; show: boolean }[] = [
      { path: '/planificateur', label: 'nav.planner', icon: 'route', tone: 'green', show: true },
      { path: '/a-proximite', label: 'nav.nearby', icon: 'compass', tone: 'blue', show: on('NEARBY') },
      { path: '/a-proximite', label: 'category.HOME', icon: 'home', tone: 'green', category: 'HOME', show: on('NEARBY') },
      { path: '/signalements', label: 'nav.reports', icon: 'warning', tone: 'red', show: on('REPORTS') },
      { path: '/contributions', label: 'nav.contributions', icon: 'pin-plus', tone: 'amber', show: on('CONTRIBUTIONS') },
    ];
    return all.filter((q) => q.show);
  });

  constructor() {
    if (this.features.enabled('HISTORY')) this.api.get<Page<Trip>>('/trips/history', { size: 4 }).then((p) => this.trips.set(p.items), () => undefined);
    if (this.features.enabled('FAVORITES')) this.api.get<Favorite[]>('/favorites').then((list) => this.favorites.set(list.slice(0, 4)), () => undefined);
  }
}
