import { Component, DestroyRef, ElementRef, computed, effect, inject, input, model, output, signal, viewChild } from '@angular/core';
import { Api, ApiError } from '../core/api';
import { categoryLabel, categoryOf } from '../core/categories';
import { FeatureService } from '../core/feature.service';
import { LocationError, currentPosition } from '../core/geolocation';
import { CodePipe, I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { LocationService } from '../core/location.service';
import { LatLon, NEARBY_CATEGORIES, Place } from '../core/models';
import { Part, fullName, highlight } from '../core/place-names';
import { account, storage } from '../core/storage';
import { OpenBadge } from '../shared/open-badge';
import { Icon, IconName, categoryIcon } from '../shared/icon';

let sequence = 0;
const RECENT = 6;
const NEARBY_SHOWN = 10;

/**
 * Champ de lieu avec suggestions pendant la saisie (motif ARIA « combobox »). Taper un type de lieu (« pharmacie »,
 * « resto », « boutique »…) propose en tête les plus proches de la personne, comme l'application.
 */
@Component({
  selector: 'app-place-search',
  imports: [Icon, CodePipe, OpenBadge, TranslatePipe],
  template: `
    <label [for]="id">{{ label() }}</label>
    <div class="box">
      <app-icon [name]="icon()" [style.color]="icon() === 'pin' ? 'var(--danger)' : 'var(--primary-ink)'" />
      <input #field type="text" [id]="id" [placeholder]="placeholder()" [value]="text()" autocomplete="off" role="combobox" aria-autocomplete="list"
             [attr.aria-expanded]="open()" [attr.aria-controls]="id + '-list'" [attr.aria-activedescendant]="active() >= 0 ? id + '-' + active() : null"
             (input)="type($any($event.target).value)" (keydown)="key($event)" (focus)="focusIn()" (blur)="blur()">
      <ng-content />
    </div>
    @if (open()) {
      <ul [id]="id + '-list'" role="listbox" [attr.aria-label]="label()">
        @if (chips()) {
          <li class="title" role="presentation"><app-icon name="compass" [size]="16" /><span class="grow">{{ 'search.aroundMe' | t }}</span></li>
          <li class="chips" role="presentation">
            @for (item of categories; track item) {
              <button type="button" class="chip" tabindex="-1" (pointerdown)="$event.preventDefault()" (click)="chooseCategory(item)"><app-icon [name]="categoryIcon(item)" [size]="16" />{{ categoryLabel(item) }}</button>
            }
          </li>
        }
        @if (!searched() && !category() && recent().length) {
          <li class="title" role="presentation"><span class="grow">{{ 'search.recent' | t }}</span><button type="button" tabindex="-1" (pointerdown)="$event.preventDefault()" (click)="clearRecent()">{{ 'search.clearRecent' | t }}</button></li>
        }
        @if (category(); as kind) {
          <li class="title" role="presentation"><app-icon [name]="categoryIcon(kind)" [size]="16" /><span class="grow">{{ 'search.nearYou' | t: { category: categoryLabel(kind) } }}</span>@if (nearbyLoading()) { <span class="spinner" aria-hidden="true"></span> }</li>
          @if (nearbyError()) { <li class="message" role="presentation">{{ nearbyError() }}</li> }
          @else if (nearby() && !nearby()!.length) { <li class="message" role="presentation">{{ 'search.nearNone' | t }}</li> }
        }
        @if (addressCount() > 1) {
          <li class="title" role="presentation"><app-icon name="landmark" [size]="16" /><span class="grow">{{ 'search.addressesWith' | t: { count: addressCount(), word: text().trim() } }}</span></li>
        }
        @for (place of shown(); track $index) {
          @if (category() && $index === nearbyCount() && $index > 0) {
            <li class="title" role="presentation"><span class="grow">{{ 'search.otherResults' | t }}</span></li>
          }
          <li role="option" [id]="id + '-' + $index" [attr.aria-selected]="$index === active()" [class.active]="$index === active()"
              (pointerdown)="$event.preventDefault()" (click)="pick(place)">
            <app-icon [name]="$index < nearbyCount() ? categoryIcon(place.type) : iconFor(place)" [size]="18" />
            <span class="grow">
              <span class="name clip">@for (part of marked(place.name); track $index) { <span [class.hit]="part.hit">{{ part.text }}</span> }</span>
              <span class="detail" [class.clip]="!searched()">{{ place.type | code: 'category' }}@if (place.detail) { <span>{{ ' · ' }}</span>@for (part of marked(place.detail); track $index) { <span [class.hit]="part.hit">{{ part.text }}</span> } }</span>
              @if (place.openingTime) { <app-open-badge class="hours" [hours]="place" /> }
            </span>
            @if (place.distanceM !== undefined) { <span class="detail num">{{ i18n.distance(place.distanceM) }}</span> }
          </li>
        } @empty {
          @if (searched() && !category()) { <li class="message" role="option" aria-disabled="true" aria-selected="false">{{ message() }}</li> }
        }
      </ul>
    }`,
  styles: `
    :host { display: block; position: relative; scroll-margin-top: 84px; }
    :host:focus-within { z-index: 8; }
    label { display: block; font-weight: 650; font-size: 14px; margin-bottom: 6px; }
    .box { display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 0 6px 0 14px; border: 1px solid var(--input-border); border-radius: 10px; background: var(--input); }
    .box:focus-within { border-color: var(--primary-ink); outline: 3px solid color-mix(in srgb, var(--primary-ink) 22%, transparent); }
    input { border: 0 !important; background: none !important; outline: 0 !important; padding: 0 !important; min-width: 0; flex: 1; text-overflow: ellipsis; }
    ul { position: absolute; z-index: 30; left: 0; right: 0; top: calc(100% + 6px); list-style: none; background: var(--card); border: 1px solid var(--border); border-radius: 12px; box-shadow: var(--shadow-lg); padding: 6px; max-height: 340px; overflow: auto; }
    li { display: flex; align-items: center; gap: 12px; padding: 9px 10px; border-radius: 8px; cursor: pointer; }
    li app-icon { color: var(--primary-ink); }
    li.active, li:hover { background: var(--primary-soft); }
    li.title { min-height: 36px; padding: 4px 10px; font-size: 13px; font-weight: 650; color: var(--muted); cursor: default; background: none; }
    li.title button { border: 0; background: none; color: var(--primary-ink); font: inherit; padding: 6px; cursor: pointer; }
    li.message { color: var(--muted); cursor: default; background: none; }
    li.title app-icon { color: var(--primary-ink); }
    li.chips { display: flex; gap: 6px; overflow-x: auto; padding: 2px 6px 8px; cursor: default; background: none; scrollbar-width: none; }
    li.chips .chip { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; flex: none; }
    .spinner { width: 14px; height: 14px; border: 2px solid var(--border); border-top-color: var(--primary-ink); border-radius: 50%; animation: spin .8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .name, .detail { display: block; }
    @media (max-width: 640px) { li { min-height: 52px; } ul { max-height: 46dvh; } }
    .name { font-weight: 600; }
    .detail { font-size: 13px; color: var(--muted); }
    .hours { margin-top: 4px; font-size: 12.5px; }
    .hit { font-weight: 750; text-decoration: underline; text-decoration-color: color-mix(in srgb, var(--primary-ink) 55%, transparent); text-underline-offset: 2px; }
    .name .hit { color: var(--primary-ink); }
    .name span, .detail.clip span { white-space: pre; }
    .detail:not(.clip) span { white-space: pre-wrap; }`,
})
export class PlaceSearch {
  readonly label = input.required<string>();
  readonly placeholder = input('');
  readonly icon = input<IconName>('pin');
  readonly near = input<LatLon | null>(null);
  readonly value = model<Place | null>(null);
  readonly picked = output<Place>();
  /** Saisie au clavier : la valeur n'est plus valable tant qu'une suggestion n'est pas choisie. */
  readonly typed = output<void>();

  protected readonly i18n = inject(I18n);
  private readonly api = inject(Api);
  private readonly features = inject(FeatureService);
  private readonly location = inject(LocationService);
  protected readonly categories = NEARBY_CATEGORIES;
  protected readonly categoryIcon = categoryIcon;
  protected readonly categoryLabel = (category: string): string => categoryLabel(this.i18n, category);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  protected readonly id = `place-${++sequence}`;
  protected readonly text = signal('');
  protected readonly results = signal<Place[]>([]);
  protected readonly message = signal('');
  protected readonly active = signal(-1);
  protected readonly focused = signal(false);
  protected readonly searched = signal(false);
  /** Derniers lieux choisis, proposés tant que rien n'est tapé. */
  protected readonly recent = signal<Place[]>([]);
  /** Type de lieu demandé par le texte, et les lieux de ce type autour de la personne. */
  protected readonly category = signal<string | null>(null);
  protected readonly nearby = signal<Place[] | null>(null);
  protected readonly nearbyLoading = signal(false);
  protected readonly nearbyError = signal('');
  private nearbyRequest = 0;
  protected readonly nearbyCount = computed(() => (this.category() ? (this.nearby()?.length ?? 0) : 0));
  /** Lieux proposés : d'abord ceux d'à côté, puis les autres résultats sans les répéter. */
  protected readonly shown = computed(() => {
    const near = this.category() ? (this.nearby() ?? []) : [];
    if (!this.searched()) return near.length ? near : this.category() ? [] : this.recent();
    const others = this.results().filter((r) => !near.some((n) => n.name === r.name && Math.abs(n.lat - r.lat) < 0.002 && Math.abs(n.lon - r.lon) < 0.002));
    // Recherche d'un type de lieu : le plus proche d'abord (tri stable, sans distance à la fin).
    if (this.category()) others.sort((a, b) => (a.distanceM ?? Infinity) - (b.distanceM ?? Infinity));
    return [...near, ...others];
  });
  /** Un seul mot tapé : nombre d'adresses complètes proposées qui le contiennent, annoncé au-dessus de la liste. */
  protected readonly addressCount = computed(() => {
    const words = this.text().trim().split(/\s+/).filter(Boolean);
    if (!this.searched() || this.category() || words.length !== 1) return 0;
    const has = (text?: string): boolean => !!text && highlight(text, words[0]).some((part) => part.hit);
    return this.results().filter((place) => has(place.name) || has(place.detail)).length;
  });
  protected readonly chips = computed(() => this.nearbyOn() && !this.text().trim());
  protected readonly open = computed(() => this.focused()
    && (this.searched() || !!this.category() || (!this.text().trim() && (this.recent().length > 0 || this.nearbyOn()))));
  private timer?: ReturnType<typeof setTimeout>;
  private closing?: ReturnType<typeof setTimeout>;
  private pickedAt = -Infinity;
  private nearbyOn(): boolean {
    return this.features.enabled('NEARBY');
  }
  private request = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      clearTimeout(this.closing);
    });
    effect(() => {
      const place = this.value();
      if (place) this.text.set(fullName(place));
    });
  }

  /** Rien n'est saisi. */
  empty(): boolean {
    return !this.value() && !this.text().trim();
  }

  focus(): void {
    this.field().nativeElement.focus();
  }

  /**
   * Valide un texte tapé sans choisir de suggestion, en retenant la première : sur téléphone, beaucoup de personnes
   * passent directement au bouton de calcul.
   */
  async resolve(): Promise<void> {
    const text = this.text().trim();
    if (this.value() || text.length < 2) return;
    const near = this.nearby();
    if (this.category() && near?.length) {
      this.value.set(near[0]);
      return;
    }
    clearTimeout(this.timer);
    const request = ++this.request;
    await this.search(text);
    if (request !== this.request || !this.results().length) return;
    this.searched.set(false);
    this.value.set(this.results()[0]);
  }

  type(text: string): void {
    // Les claviers prédictifs valident parfois leur mot juste après le choix : cela ne doit pas l'effacer.
    if (this.value() && performance.now() - this.pickedAt < 500) {
      this.field().nativeElement.value = this.text();
      return;
    }
    this.text.set(text);
    this.value.set(null);
    this.typed.emit();
    clearTimeout(this.timer);
    this.request++;
    this.askNearby(this.nearbyOn() ? categoryOf(text) : null);
    if (text.trim().length < 2) {
      this.searched.set(false);
      return;
    }
    this.timer = setTimeout(() => void this.search(text), 280);
  }

  key(event: KeyboardEvent): void {
    if (!this.open()) return;
    const last = this.shown().length - 1;
    if (event.key === 'ArrowDown') this.active.update((i) => Math.min(last, i + 1));
    else if (event.key === 'ArrowUp') this.active.update((i) => Math.max(0, i - 1));
    else if (event.key === 'Escape') this.focused.set(false);
    else if (event.key === 'Enter' && last >= 0) this.pick(this.shown()[Math.max(0, this.active())]);
    else return;
    event.preventDefault();
  }

  pick(place: Place): void {
    this.pickedAt = performance.now();
    this.value.set(place);
    this.text.set(fullName(place));
    this.searched.set(false);
    const others = this.recent().filter((item) => item.name !== place.name || item.detail !== place.detail);
    storage.set(account.key('recentPlaces'), [{ ...place, distanceM: undefined }, ...others].slice(0, RECENT));
    if (matchMedia('(pointer: coarse)').matches) this.field().nativeElement.blur(); // Referme le clavier du téléphone.
    this.picked.emit(place);
  }

  chooseCategory(category: string): void {
    const label = categoryLabel(this.i18n, category);
    this.field().nativeElement.value = label;
    this.type(label);
  }

  clearRecent(): void {
    storage.remove(account.key('recentPlaces'));
    this.recent.set([]);
  }

  /** Sur petit écran, le champ remonte sous l'en-tête pour laisser voir les suggestions malgré le clavier. */
  focusIn(): void {
    clearTimeout(this.closing);
    this.focused.set(true);
    this.active.set(-1);
    this.recent.set(storage.get<Place[]>(account.key('recentPlaces')) ?? []);
    // Taper remplace directement l'ancien lieu, sans avoir à l'effacer lettre par lettre.
    this.field().nativeElement.select();
    if (matchMedia('(max-width: 1000px)').matches) this.host.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  blur(): void {
    // La liste survit un instant au champ : au doigt, l'appui sur une suggestion peut arriver après la perte du focus.
    clearTimeout(this.closing);
    this.closing = setTimeout(() => this.focused.set(false), 200);
  }

  /** Mots tapés mis en évidence dans une suggestion (pas dans les lieux récents, choisis sans rien taper). */
  protected marked(text: string): Part[] {
    return this.searched() ? highlight(text, this.text()) : [{ text, hit: false }];
  }

  iconFor(place: Place): IconName {
    return place.source === 'WAKACM' ? 'landmark' : place.type === 'STREET' ? 'route' : place.type === 'CITY' ? 'building' : 'pin';
  }

  /** Position qui compte pour classer les résultats : le point choisi, sinon la personne elle-même. */
  private around(): LatLon | null {
    return this.near() ?? this.location.position();
  }

  private askNearby(category: string | null): void {
    if (category === this.category()) return;
    const request = ++this.nearbyRequest;
    this.category.set(category);
    this.nearby.set(null);
    this.nearbyError.set('');
    this.nearbyLoading.set(!!category);
    if (category) void this.loadNearby(category, request);
  }

  private async loadNearby(category: string, request: number): Promise<void> {
    let places: Place[] | null = null;
    let error = '';
    try {
      const center = this.location.position() ?? this.near() ?? (await currentPosition());
      places = (await this.api.get<Place[]>('/places/nearby', { category, lat: center.lat, lon: center.lon, lang: this.i18n.lang() }))
        .slice(0, NEARBY_SHOWN);
    } catch (failure) {
      if (failure instanceof LocationError) {
        error = this.i18n.t('search.needPosition');
      } else {
        const code = ApiError.from(failure).code;
        // Serveur pas encore à jour pour ce type de lieu : rien à proposer, ce n'est pas une panne.
        if (code === 'CATEGORY_UNKNOWN') places = [];
        else error = this.i18n.error(code);
      }
    }
    if (request !== this.nearbyRequest) return;
    this.nearby.set(places);
    this.nearbyError.set(error);
    this.nearbyLoading.set(false);
    this.active.set(-1);
  }

  private async search(text: string): Promise<void> {
    const request = this.request;
    const near = this.around();
    let places: Place[] = [];
    let message = this.i18n.t('search.empty');
    try {
      places = (await this.api.get<{ places: Place[] }>('/places/search', { q: text, lat: near?.lat, lon: near?.lon, lang: this.i18n.lang() })).places;
    } catch (error) {
      message = this.i18n.error(ApiError.from(error).code);
    }
    if (request !== this.request) return;
    this.results.set(places);
    this.message.set(message);
    this.active.set(-1);
    this.searched.set(true);
  }
}
