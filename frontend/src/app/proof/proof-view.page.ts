import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { Api, ApiError } from '../core/api';
import { I18n, Key, TranslatePipe } from '../core/i18n/i18n.service';
import { LocationProofView } from '../core/models';
import { Logo } from '../layouts/logo';
import { MapView } from '../map/map-view';
import { Icon, IconName } from '../shared/icon';

export type Tone = 'good' | 'warn' | 'unknown';

/** Lecture de la précision pour l'administrateur : à 30 m près, on sait devant quelle maison la personne se tenait. */
export const accuracyTone = (metres: number): Tone => (metres <= 30 ? 'good' : 'warn');

/** Position simulée : signalée par le téléphone sous Android, inconnue depuis un navigateur. */
export const mockTone = (mocked: boolean | null): Tone => (mocked === false ? 'good' : mocked ? 'warn' : 'unknown');

/**
 * Page publique d'une preuve de position, ouverte par les administrateurs (ex. KIFAA) depuis le lien reçu : carte,
 * photo prise à l'instant, heure du serveur, précision du GPS et points à vérifier avant de certifier.
 */
@Component({
  selector: 'app-proof-view',
  imports: [Icon, Logo, MapView, TranslatePipe],
  template: `
    <header class="top"><app-logo /><span class="tag"><app-icon name="shield-check" [size]="16" />{{ 'proof.view.tag' | t }}</span></header>
    <main class="wrap">
      @if (proof(); as p) {
        <div class="head">
          <div>
            <p class="muted small-text">{{ 'proof.view.reference' | t }} <strong class="ref">{{ p.reference }}</strong></p>
            <h1>{{ 'proof.view.title' | t: { person: p.person } }}</h1>
            <p class="muted">{{ p.address || (p.lat.toFixed(6) + ', ' + p.lon.toFixed(6)) }}</p>
          </div>
          <button type="button" class="btn ghost no-print" (click)="print()"><app-icon name="download" [size]="18" />{{ 'proof.view.print' | t }}</button>
        </div>
        <div class="grid">
          <figure class="card photo">
            <img [src]="photo()" [alt]="'proof.photoAlt' | t" (error)="photoFailed.set(true)">
            @if (photoFailed()) { <p class="muted">{{ 'proof.view.photoGone' | t }}</p> }
            <figcaption class="small-text"><app-icon name="camera" [size]="16" />{{ 'proof.view.liveOnly' | t }}</figcaption>
          </figure>
          <div class="card map-card">
            <app-map [destination]="marker()" [center]="marker().point" [pointZoom]="17" />
            <div class="links no-print">
              <a [href]="osm()" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>
              <a [href]="google()" target="_blank" rel="noopener noreferrer">Google Maps</a>
            </div>
          </div>
        </div>
        <section class="card facts">
          <h2>{{ 'proof.view.facts' | t }}</h2>
          <dl>
            @for (fact of facts(); track fact.label) {
              <div [class]="fact.tone"><dt><app-icon [name]="fact.icon" [size]="18" />{{ fact.label | t }}</dt><dd>{{ fact.value }}</dd></div>
            }
          </dl>
        </section>
        <section class="card how">
          <h2>{{ 'proof.view.howTitle' | t }}</h2>
          <ol>
            <li>{{ 'proof.view.how1' | t }}</li>
            <li>{{ 'proof.view.how2' | t }}</li>
            <li>{{ 'proof.view.how3' | t }}</li>
          </ol>
          <p class="muted small-text">{{ 'proof.view.limits' | t }}</p>
        </section>
      } @else if (error()) {
        <section class="card gone"><app-icon name="lock" [size]="34" /><h1>{{ 'proof.view.unavailable' | t }}</h1><p class="muted">{{ error() }}</p></section>
      } @else {
        <p class="muted d-flex align-items-center gap-2" role="status"><span class="spinner-border spinner-border-sm text-success" aria-hidden="true"></span>{{ 'common.loading' | t }}</p>
      }
    </main>`,
  styles: `
    :host { display: block; min-height: 100dvh; background: var(--bg); }
    .top { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 24px; border-bottom: 1px solid var(--border); background: var(--card); }
    .tag { display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: 99px; background: var(--primary-soft); color: var(--primary-ink); font-weight: 700; font-size: 13px; }
    .wrap { max-width: 1100px; margin: 0 auto; padding: 28px 24px 56px; display: grid; gap: 18px; }
    .head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
    .head h1 { font-size: 28px; margin: 4px 0; }
    .ref { font-family: ui-monospace, monospace; letter-spacing: .04em; color: var(--text); }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
    .photo { margin: 0; padding: 10px; display: grid; gap: 8px; }
    .photo img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 12px; background: var(--input); }
    .photo figcaption { display: flex; align-items: center; gap: 6px; color: var(--primary-ink); font-weight: 650; }
    .map-card { padding: 0; overflow: hidden; display: grid; grid-template-rows: 1fr auto; min-height: 320px; }
    .map-card app-map { min-height: 300px; }
    .links { display: flex; gap: 16px; padding: 10px 14px; border-top: 1px solid var(--border); font-weight: 650; font-size: 14px; }
    .facts h2, .how h2 { font-size: 18px; margin-bottom: 14px; }
    dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 10px; }
    dl > div { padding: 12px 14px; border-radius: 12px; border: 1px solid var(--border); background: var(--input); }
    dt { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--muted); font-weight: 650; }
    dd { margin: 4px 0 0; font-weight: 700; }
    dl > .good { border-color: color-mix(in srgb, var(--primary-ink) 40%, transparent); background: var(--primary-soft); }
    dl > .good dt app-icon { color: var(--primary-ink); }
    dl > .warn { border-color: color-mix(in srgb, var(--danger) 45%, transparent); background: color-mix(in srgb, var(--danger) 9%, var(--card)); }
    dl > .warn dt app-icon { color: var(--danger); }
    .how ol { display: grid; gap: 8px; padding-left: 20px; margin-bottom: 12px; }
    .gone { text-align: center; display: grid; justify-items: center; gap: 10px; padding: 48px 20px; }
    .gone app-icon { color: var(--muted); }
    @media (max-width: 800px) { .grid { grid-template-columns: 1fr; } .wrap { padding: 18px 14px 40px; } .head h1 { font-size: 23px; } .top { padding: 12px 14px; } }
    @media print { .no-print { display: none !important; } .top { border: 0; } .card { box-shadow: none; break-inside: avoid; } }`,
})
export class ProofViewPage implements OnInit {
  readonly token = input.required<string>();
  protected readonly i18n = inject(I18n);
  private readonly api = inject(Api);
  protected readonly proof = signal<LocationProofView | null>(null);
  protected readonly error = signal('');
  protected readonly photoFailed = signal(false);
  protected readonly photo = computed(() => `/api/v1/proofs/${encodeURIComponent(this.token())}/photo`);
  protected readonly marker = computed(() => {
    const p = this.proof()!;
    return { label: p.person, point: { lat: p.lat, lon: p.lon } };
  });
  protected readonly osm = computed(() => {
    const p = this.proof()!;
    return `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=19/${p.lat}/${p.lon}`;
  });
  protected readonly google = computed(() => {
    const p = this.proof()!;
    return `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`;
  });
  protected readonly facts = computed(() => {
    const p = this.proof();
    if (!p) return [];
    const mocked: Key = p.mocked === false ? 'proof.view.mockNo' : p.mocked ? 'proof.view.mockYes' : 'proof.view.mockUnknown';
    const list: { label: Key; value: string; icon: IconName; tone: Tone }[] = [
      { label: 'proof.view.takenAt', value: this.i18n.dateTime(p.takenAt), icon: 'clock', tone: 'unknown' },
      { label: 'proof.view.accuracy', value: '± ' + this.i18n.distance(p.accuracyM), icon: 'locate', tone: accuracyTone(p.accuracyM) },
      { label: 'proof.view.mocked', value: this.i18n.t(mocked), icon: 'shield-alert', tone: mockTone(p.mocked) },
      { label: 'proof.view.coordinates', value: `${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}`, icon: 'pin', tone: 'unknown' },
      { label: 'proof.view.expires', value: this.i18n.dateTime(p.expiresAt), icon: 'lock', tone: 'unknown' },
      { label: 'proof.view.views', value: String(p.views), icon: 'eye', tone: 'unknown' },
    ];
    return list;
  });

  constructor() {
    // Lien privé : jamais dans les moteurs de recherche.
    const meta = inject(Meta);
    meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    inject(DestroyRef).onDestroy(() => meta.updateTag({ name: 'robots', content: 'index, follow' }));
  }

  ngOnInit(): void {
    void this.load();
  }

  print(): void {
    window.print();
  }

  private async load(): Promise<void> {
    try {
      this.proof.set(await this.api.get<LocationProofView>(`/proofs/${encodeURIComponent(this.token())}`));
    } catch (error) {
      this.error.set(this.i18n.error(ApiError.from(error).code));
    }
  }
}
