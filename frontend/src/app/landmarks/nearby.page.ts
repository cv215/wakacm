import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api, ApiError } from '../core/api';
import { categoryLabel } from '../core/categories';
import { FeatureService } from '../core/feature.service';
import { LocationError, currentPosition } from '../core/geolocation';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { LatLon, NEARBY_CATEGORIES, Place } from '../core/models';
import { ToastService } from '../core/toast.service';
import { distance, toCoord } from '../map/geo';
import { MapView } from '../map/map-view';
import { PlaceSearch } from '../map/place-search';
import { PlannerStore } from '../routing/planner.store';
import { Icon, categoryIcon } from '../shared/icon';
import { OpenBadge } from '../shared/open-badge';

/** Résultats montrés d'un coup, puis par tranche avec « Voir plus ». */
const PAGE = 8;
/** Déplacement de la carte au-delà duquel on cherche dans le nouveau secteur. */
const EXPLORE_M = 1200;
const EXPLORE_DELAY_MS = 900;
/** Durée de vie des réponses gardées en mémoire. */
const CACHE_MS = 3 * 60_000;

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
              @for (place of list.slice(0, shown()); track $index) {
                <li [class.on]="place === active()"><div class="grow"><strong>{{ place.name }}</strong><p class="muted small-text">{{ i18n.distance(place.distanceM ?? 0) }}{{ place.detail ? ' · ' + place.detail : '' }}</p>@if (place.openingTime) { <app-open-badge class="mt-xs" [hours]="place" [full]="true" /> }</div>
                  @if (place.businessId && features.enabled('BUSINESSES')) { <a class="btn ghost small" [routerLink]="['/etablissements', place.businessId]">{{ 'common.details' | t }}</a> }
                  <button type="button" class="btn small" (click)="go(place)">{{ 'common.goThere' | t }}</button></li>
              } @empty { <li class="muted">{{ 'nearby.empty' | t }}</li> }
            </ul>
            @if (list.length > shown()) { <button type="button" class="btn ghost more" (click)="showMore()">{{ 'nearby.more' | t: { count: Math.min(PAGE, list.length - shown()) } }}</button> }
          }
        </div>
        <section class="card map">
          <app-map [places]="places() ?? []" [origin]="origin()" [center]="center()" [autoFrame]="!fromMap()" (placeClick)="active.set($event)" (explored)="explored($event)" />
          @if (elsewhere()) { <button type="button" class="btn small here" (click)="searchHere()"><app-icon name="search" [size]="16" />{{ 'nearby.searchArea' | t }}</button> }
        </section>
      </div>
    </div>`,
  styles: `
    .layout { display: grid; grid-template-columns: minmax(340px, 420px) minmax(0, 1fr); gap: 20px; align-items: start; }
    .map { padding: 0; overflow: hidden; position: sticky; top: 94px; height: calc(100dvh - 130px); min-height: 420px; }
    app-map { height: 100%; }
    .here { position: absolute; top: 14px; left: 50%; transform: translateX(-50%); z-index: 2; box-shadow: 0 6px 18px rgb(0 0 0 / .25); }
    .more { width: 100%; margin-top: 10px; }
    .mt-xs { margin-top: 6px; }
    li.on { border-color: var(--primary-ink) !important; }
    @media (max-width: 1000px) { .layout { grid-template-columns: minmax(0, 1fr); } .map { position: relative; height: 38dvh; min-height: 240px; order: -1; } }`,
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
  protected readonly PAGE = PAGE;
  protected readonly Math = Math;
  /** Résultats affichés : les plus proches d'abord, la suite à la demande. */
  protected readonly shown = signal(PAGE);
  /** Centre de la carte quand l'utilisateur l'a déplacée loin du point recherché. */
  protected readonly elsewhere = signal<LatLon | null>(null);
  /** Recherche lancée depuis la carte : on garde le cadrage choisi par l'utilisateur. */
  protected readonly fromMap = signal(false);
  private readonly cache = new Map<string, { at: number; places: Place[] }>();
  private exploreTimer?: ReturnType<typeof setTimeout>;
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

  setCenter(place: Place, fromMap = false): void {
    this.fromMap.set(fromMap);
    this.elsewhere.set(null);
    this.around.set(place);
    this.center.set(place);
    void this.search();
  }

  choose(category: string): void {
    this.category.set(category);
    void this.search();
  }

  showMore(): void {
    this.shown.update((count) => count + PAGE);
  }

  /** Carte déplacée à la main : si l'on regarde un autre secteur, on propose (puis lance) la recherche à cet endroit. */
  explored(bounds: { getCenter(): { lat: number; lng: number } }): void {
    const { lat, lng } = bounds.getCenter();
    const point = { lat, lon: lng };
    const center = this.center();
    clearTimeout(this.exploreTimer);
    if (center && distance(toCoord(center), toCoord(point)) < EXPLORE_M) {
      this.elsewhere.set(null);
      return;
    }
    this.elsewhere.set(point);
    // Chargement progressif : après une courte pause de l'utilisateur, la zone regardée est chargée d'elle-même.
    this.exploreTimer = setTimeout(() => this.searchHere(), EXPLORE_DELAY_MS);
  }

  searchHere(): void {
    clearTimeout(this.exploreTimer);
    const point = this.elsewhere();
    if (point) this.setCenter({ source: 'USER', type: 'OTHER', name: this.i18n.t('nearby.mapArea'), ...point }, true);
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
    this.shown.set(PAGE);
    // Même catégorie, même point (à 100 m près), il y a peu : la réponse précédente suffit, sans appel au serveur.
    const key = `${this.category()}:${center.lat.toFixed(3)}:${center.lon.toFixed(3)}:${this.i18n.lang()}`;
    const known = this.cache.get(key);
    if (known && Date.now() - known.at < CACHE_MS) {
      this.places.set(known.places);
      return;
    }
    // Les résultats déjà affichés restent visibles pendant le chargement de la nouvelle zone.
    if (!this.places()?.length) this.loading.set(true);
    try {
      const found = await this.api.get<Place[]>('/places/nearby', { category: this.category(), lat: center.lat, lon: center.lon, lang: this.i18n.lang() });
      const sorted = [...found].sort((a, b) => (a.distanceM ?? Infinity) - (b.distanceM ?? Infinity));
      if (this.center() !== center) return;
      this.cache.set(key, { at: Date.now(), places: sorted });
      this.places.set(sorted);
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
