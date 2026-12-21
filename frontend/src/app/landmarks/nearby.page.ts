import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api, ApiError } from '../core/api';
import { categoryLabel } from '../core/categories';
import { FeatureService } from '../core/feature.service';
import { LocationError, currentPosition } from '../core/geolocation';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { LatLon, NEARBY_CATEGORIES, Place } from '../core/models';
import { ToastService } from '../core/toast.service';
import { MapView } from '../map/map-view';
import { PlaceSearch } from '../map/place-search';
import { PlannerStore } from '../routing/planner.store';
import { Icon, categoryIcon } from '../shared/icon';
import { OpenBadge } from '../shared/open-badge';

@Component({
  selector: 'app-nearby',
  imports: [Icon, MapView, OpenBadge, PlaceSearch, RouterLink, TranslatePipe],
  template: `
    <div class="page">
      <div class="page-head"><div><h1>{{ 'nav.nearby' | t }}</h1><p>{{ 'nearby.text' | t }}</p></div></div>
      <div class="layout">
        <div class="grid side">
          <section class="card">
            <app-place-search [label]="'nearby.around' | t" icon="origin" [placeholder]="'planner.originPlaceholder' | t" [(value)]="around" (picked)="setCenter($event)">
              <button type="button" class="icon-btn bare" (click)="locate()" [attr.aria-label]="'planner.locate' | t"><app-icon name="locate" /></button>
            </app-place-search>
            @if (error()) { <p class="notice warn small-text mt"><app-icon name="warning" [size]="18" />{{ error() }}</p> }
            <div class="chips scroll mt">@for (item of categories; track item) { <button type="button" class="chip" [attr.aria-pressed]="category() === item" (click)="choose(item)"><app-icon [name]="icon(item)" [size]="16" />{{ label(item) }}</button> }</div>
          </section>
          @if (loading()) { <p class="muted">{{ 'common.loading' | t }}</p> }
          @else if (places(); as list) {
            <ul class="list">
              @for (place of list; track $index) {
                <li [class.on]="place === active()"><div class="grow"><strong>{{ place.name }}</strong><p class="muted small-text">{{ i18n.distance(place.distanceM ?? 0) }}{{ place.detail ? ' · ' + place.detail : '' }}</p>@if (place.openingTime) { <app-open-badge class="mt-xs" [hours]="place" [full]="true" /> }</div>
                  @if (place.businessId && features.enabled('BUSINESSES')) { <a class="btn ghost small" [routerLink]="['/etablissements', place.businessId]">{{ 'common.details' | t }}</a> }
                  <button type="button" class="btn small" (click)="go(place)">{{ 'common.goThere' | t }}</button></li>
              } @empty { <li class="muted">{{ 'nearby.empty' | t }}</li> }
            </ul>
          }
        </div>
        <section class="card map"><app-map [places]="places() ?? []" [origin]="origin()" [center]="center()" (placeClick)="active.set($event)" /></section>
      </div>
    </div>`,
  styles: `
    .layout { display: grid; grid-template-columns: minmax(340px, 420px) minmax(0, 1fr); gap: 20px; align-items: start; }
    .map { padding: 0; overflow: hidden; position: sticky; top: 94px; height: calc(100dvh - 130px); min-height: 420px; }
    app-map { height: 100%; }
    .mt-xs { margin-top: 6px; }
    li.on { border-color: var(--primary-ink) !important; }
    @media (max-width: 1000px) { .layout { grid-template-columns: minmax(0, 1fr); } .map { position: static; height: 38dvh; min-height: 240px; order: -1; } }`,
})
export class NearbyPage {
  protected readonly i18n = inject(I18n);
  protected readonly features = inject(FeatureService);
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly planner = inject(PlannerStore);
  private readonly router = inject(Router);
  protected readonly categories = NEARBY_CATEGORIES;
  protected readonly icon = categoryIcon;
  protected readonly label = (category: string): string => categoryLabel(this.i18n, category);
  /** « /a-proximite?categorie=SHOP » : ouverte depuis les favoris ou un lien, la page montre ce type de lieu. */
  protected readonly category = signal<string>(this.requested());
  protected readonly around = signal<Place | null>(this.planner.origin());
  protected readonly center = signal<LatLon | null>(this.planner.origin());
  protected readonly places = signal<Place[] | null>(null);
  protected readonly active = signal<Place | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly origin = computed(() => {
    const center = this.center();
    return center ? { label: this.around()?.name ?? '', point: center } : null;
  });

  constructor() {
    if (this.center()) void this.search();
    else void this.locate();
  }

  async locate(): Promise<void> {
    this.error.set('');
    try {
      this.setCenter({ source: 'USER', type: 'OTHER', name: this.i18n.t('planner.myPosition'), ...(await currentPosition()) });
    } catch (error) {
      if (!(error instanceof LocationError)) throw error;
      this.error.set(this.i18n.error(error.code));
    }
  }

  setCenter(place: Place): void {
    this.around.set(place);
    this.center.set(place);
    void this.search();
  }

  choose(category: string): void {
    this.category.set(category);
    void this.search();
  }

  private requested(): string {
    const asked = inject(ActivatedRoute).snapshot.queryParamMap.get('categorie');
    return asked && (NEARBY_CATEGORIES as readonly string[]).includes(asked) ? asked : 'PHARMACY';
  }

  go(place: Place): void {
    this.planner.goTo(place);
    void this.router.navigateByUrl('/planificateur');
  }

  private async search(): Promise<void> {
    const center = this.center();
    if (!center) return;
    this.loading.set(true);
    try {
      this.places.set(await this.api.get<Place[]>('/places/nearby', { category: this.category(), lat: center.lat, lon: center.lon, lang: this.i18n.lang() }));
    } catch (error) {
      // Serveur pas encore à jour pour ce type de lieu : la liste est simplement vide.
      if (ApiError.from(error).code === 'CATEGORY_UNKNOWN') {
        this.places.set([]);
        return;
      }
      this.places.set(null);
      this.toasts.error(error);
    } finally {
      this.loading.set(false);
    }
  }
}
