import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { Api, ApiError } from '../core/api';
import { CodePipe, I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { RouteInfo, SharedTrip } from '../core/models';
import { Logo } from '../layouts/logo';
import { bearing, decodeShape, toCoord } from '../map/geo';
import { MapView, UserPosition } from '../map/map-view';
import { Icon, MODE_ICONS } from '../shared/icon';

const REFRESH_MS = 10_000;

/** Suivi public d'un trajet partagé : aucun compte requis, aucune donnée personnelle affichée. */
@Component({
  selector: 'app-shared-trip',
  imports: [CodePipe, Icon, Logo, MapView, TranslatePipe],
  template: `
    @if (trip(); as t) {
      <app-map [routes]="[route()!]" [selectedId]="0" [destination]="route()!.destination" [user]="user()" [guidance]="true" />
    }
    <section class="card" aria-live="polite">
      <app-logo />
      @if (trip(); as t) {
        <div><p class="muted hrow"><app-icon [name]="icons[t.mode]" [size]="18" />{{ t.mode | code: 'mode' }}</p><h1>{{ 'shared.title' | t: { destination: t.destination } }}</h1></div>
        @if (t.status !== 'IN_PROGRESS') { <p class="notice"><app-icon name="flag" />{{ (t.status === 'FINISHED' ? 'shared.finished' : 'shared.stopped') | t }}</p> }
        @else if (!t.position) { <p class="notice"><app-icon name="locate" />{{ 'shared.waiting' | t }}</p> }
        @else {
          <div class="figures"><div><span class="muted">{{ 'nav.timeLeft' | t }}</span><strong class="num">{{ i18n.duration(t.remainingS!) }}</strong></div><div><span class="muted">{{ 'nav.distanceLeft' | t }}</span><strong class="num">{{ i18n.distance(t.remainingM!) }}</strong></div></div>
          <progress [value]="t.totalM - t.remainingM!" [max]="t.totalM" [attr.aria-label]="'shared.progress' | t"></progress>
          <p class="muted small-text">{{ 'shared.updated' | t: { time: i18n.time(t.positionAt!) } }}</p>
        }
        <p class="muted small-text">{{ 'shared.expires' | t: { time: i18n.dateTime(t.expiresAt) } }}</p>
      } @else if (error()) {
        <div><h1>{{ 'shared.unavailable' | t }}</h1><p class="muted">{{ error() }}</p></div>
      } @else { <p class="muted d-flex align-items-center gap-2" role="status"><span class="spinner-border spinner-border-sm text-success" aria-hidden="true"></span>{{ 'common.loading' | t }}</p> }
    </section>`,
  styles: `
    :host { display: block; position: fixed; inset: 0; }
    app-map { position: absolute; inset: 0; }
    section { position: absolute; left: 20px; top: 20px; width: min(390px, calc(100vw - 24px)); display: grid; gap: 16px; box-shadow: var(--shadow-lg); }
    h1 { font-size: 22px; margin-top: 4px; }
    .figures { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .figures span { display: block; font-size: 13px; }
    .figures strong { font: 800 22px var(--heading); }
    progress { width: 100%; height: 8px; accent-color: var(--primary-ink); }
    @media (max-width: 640px) { section { left: 12px; right: 12px; top: auto; bottom: 12px; width: auto; } app-map { bottom: 240px; } }`,
})
export class SharedTripPage implements OnInit {
  readonly token = input.required<string>();
  protected readonly i18n = inject(I18n);
  private readonly api = inject(Api);
  protected readonly icons = MODE_ICONS;
  protected readonly trip = signal<SharedTrip | null>(null);
  protected readonly error = signal('');
  private readonly shape = computed(() => this.trip()?.shape ?? '');

  /** Ne dépend que du tracé : la carte n'est pas recadrée à chaque actualisation. */
  protected readonly route = computed<RouteInfo | null>(() => {
    const shape = this.shape();
    const trip = this.trip();
    if (!shape || !trip) return null;
    const end = { label: trip.destination, point: trip.destinationPoint };
    return { id: 0, recommended: true, mode: trip.mode, origin: end, destination: end, distanceM: trip.totalM, durationS: 0, shape, steps: [], landmarks: [], alerts: [], toll: false, highway: false, ferry: false };
  });
  protected readonly user = computed<UserPosition | null>(() => {
    const position = this.trip()?.position;
    if (!position) return null;
    const line = decodeShape(this.shape());
    const index = line.findIndex(([lon, lat]) => Math.abs(lat - position.lat) < 0.0005 && Math.abs(lon - position.lon) < 0.0005);
    return { ...position, heading: index >= 0 && index < line.length - 1 ? bearing(toCoord(position), line[index + 1]) : 0 };
  });

  constructor() {
    const timer = setInterval(() => void this.refresh(), REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  ngOnInit(): void {
    void this.refresh();
  }

  private async refresh(): Promise<void> {
    if (document.hidden && this.trip()) return;
    try {
      this.trip.set(await this.api.get<SharedTrip>(`/shared-trips/${encodeURIComponent(this.token())}`));
    } catch (error) {
      const failure = ApiError.from(error);
      if (failure.offline && this.trip()) return;
      this.trip.set(null);
      this.error.set(this.i18n.error(failure.code));
    }
  }
}
