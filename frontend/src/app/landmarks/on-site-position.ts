import { Component, DestroyRef, computed, inject, input, model, signal } from '@angular/core';
import { LocationErrorCode, locationErrorCode } from '../core/geolocation';
import { I18n, Key, TranslatePipe } from '../core/i18n/i18n.service';
import { LivePosition } from '../core/location.service';
import { MapView } from '../map/map-view';
import { Icon } from '../shared/icon';

/** Même limite que le serveur : au-delà, le point peut tomber chez le voisin. */
const ACCEPTED_M = 30;
/** Assez précis pour ne pas attendre mieux. */
const EXCELLENT_M = 8;
/** Les premières mesures d'un GPS sont les moins bonnes : on lui laisse le temps de s'affiner. */
const SETTLE_MS = 8_000;
const SLOW_MS = 25_000;
const RETRY_MS = 2_000;

/** Position prise par le GPS pendant que la personne se trouve au lieu qu'elle ajoute. Rien ne se choisit à distance. */
@Component({
  selector: 'app-on-site-position',
  imports: [Icon, MapView, TranslatePipe],
  template: `
    <div class="notice"><app-icon name="pin" [size]="22" /><div><strong>{{ titleKey() | t }}</strong><p>{{ textKey() | t }}</p></div></div>
    @if (position(); as p) {
      <p class="done" role="status"><app-icon name="check" [size]="18" /><span>{{ 'onSite.done' | t: { metres: round(p.accuracy) } }}</span></p>
    } @else if (measuring()) {
      <p class="small-text" role="status">{{ best() ? ('onSite.measuring' | t: { metres: round(best()!.accuracy) }) : ('onSite.searching' | t) }}</p>
      @if (slow()) { <p class="error-text small-text" role="alert">{{ 'onSite.slow' | t }}</p> }
    }
    @if (error(); as code) { <p class="error-text small-text" role="alert">{{ code === 'GPS_DENIED' ? ('onSite.denied' | t) : ('onSite.unavailable' | t) }}</p> }
    @if (marker(); as m) { <app-map [destination]="m" [center]="m.point" [pointZoom]="17.5" /> }
    @if (position()) { <p class="muted small-text">{{ 'onSite.check' | t }}</p> }
    <button type="button" class="btn block" [class.ghost]="position()" [disabled]="measuring()" (click)="measure()"><app-icon name="locate" [size]="18" />{{ (measuring() ? 'onSite.wait' : position() ? 'onSite.again' : 'onSite.start') | t }}</button>`,
  styles: `
    :host { display: grid; gap: 10px; margin-bottom: 18px; }
    .notice { display: flex; gap: 12px; padding: 12px 14px; border-radius: 12px; background: var(--primary-soft); }
    .notice app-icon { color: var(--danger); flex: none; }
    .notice p { font-size: 14px; margin-top: 3px; }
    .done { display: flex; align-items: center; gap: 8px; font-weight: 650; color: var(--primary-ink); }
    app-map { height: 240px; border-radius: 12px; overflow: hidden; border: 1px solid var(--border); }
    .error-text { color: var(--danger); }`,
})
export class OnSitePosition {
  readonly position = model<LivePosition | null>(null);
  /** Textes de l'encadré : ajout d'un lieu par défaut, preuve de position ailleurs. */
  readonly titleKey = input<Key>('onSite.title');
  readonly textKey = input<Key>('onSite.text');
  protected readonly best = signal<LivePosition | null>(null);
  protected readonly measuring = signal(false);
  protected readonly slow = signal(false);
  protected readonly error = signal<LocationErrorCode | null>(null);
  protected readonly round = Math.ceil;
  private readonly i18n = inject(I18n);
  protected readonly marker = computed(() => {
    const point = this.position() ?? this.best();
    return point ? { label: this.i18n.t('picker.selected'), point } : null;
  });
  private watch: number | null = null;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private settled = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.halt());
  }

  measure(): void {
    this.halt();
    this.position.set(null);
    this.best.set(null);
    this.error.set(null);
    this.slow.set(false);
    this.settled = false;
    if (!('geolocation' in navigator)) {
      this.error.set('GPS_UNAVAILABLE');
      return;
    }
    this.measuring.set(true);
    this.timers = [
      setTimeout(() => { this.settled = true; this.accept(); }, SETTLE_MS),
      setTimeout(() => this.slow.set(true), SLOW_MS),
    ];
    this.listen();
  }

  private listen(): void {
    if (this.watch !== null) navigator.geolocation.clearWatch(this.watch);
    this.watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        this.error.set(null);
        const best = this.best();
        if (!best || coords.accuracy <= best.accuracy) this.best.set({ lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy });
        this.accept();
      },
      (error) => {
        // Un délai dépassé n'arrête pas le suivi : la mesure suivante peut réussir.
        if (error.code === error.TIMEOUT) return;
        this.error.set(locationErrorCode(error));
        // GPS coupé un instant ou pas encore activé : la mesure reprend seule.
        if (error.code !== error.PERMISSION_DENIED) this.timers.push(setTimeout(() => this.listen(), RETRY_MS));
        else this.halt();
      },
      // Jamais une ancienne position : elle pourrait dater d'un autre endroit.
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  }

  private accept(): void {
    const best = this.best();
    if (!best || best.accuracy > (this.settled ? ACCEPTED_M : EXCELLENT_M)) return;
    this.halt();
    this.position.set(best);
  }

  private halt(): void {
    this.timers.forEach((timer) => clearTimeout(timer));
    if (this.watch !== null) navigator.geolocation.clearWatch(this.watch);
    this.watch = null;
    this.measuring.set(false);
  }
}
