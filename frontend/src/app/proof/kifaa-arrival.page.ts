import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Api, ApiError } from '../core/api';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { LivePosition } from '../core/location.service';
import { ToastService } from '../core/toast.service';
import { OnSitePosition } from '../landmarks/on-site-position';
import { Icon } from '../shared/icon';
import { LiveCamera, LiveShot } from './live-camera';
import { FRESH_MS } from './location-proof.page';

interface KifaaRequest { transactionReference: string; supplierName: string | null; forCourier: boolean; expiresAt: string | null; }
interface KifaaSent { transactionReference: string; reference: string; status: 'CONFIRMED' | 'REVIEW' | 'SUSPECT'; address: string | null; }

/**
 * Livraison KIFAA : arrivé chez le client, le livreur (ou le fournisseur) ouvre le lien reçu de KIFAA, prend sa position
 * GPS du moment et une photo du lieu. MyWakaCM les transmet directement au serveur KIFAA : le client est prévenu et
 * les administrateurs KIFAA peuvent vérifier que la position est réelle.
 */
@Component({
  selector: 'app-kifaa-arrival',
  imports: [Icon, LiveCamera, OnSitePosition, TranslatePipe],
  template: `
    <div class="page narrow">
      <div class="page-head"><div><h1>{{ 'kifaa.title' | t }}</h1><p>{{ 'kifaa.text' | t }}</p></div></div>

      @if (sent(); as s) {
        <section class="card done" aria-live="polite">
          <div class="card-head"><span class="badge"><app-icon name="shield-check" [size]="22" /></span>
            <div><h2>{{ 'kifaa.sent' | t }}</h2><p>{{ 'kifaa.sentText' | t: { ref: s.transactionReference } }}</p></div></div>
          @if (s.address) { <p><app-icon name="pin" [size]="16" /> {{ s.address }}</p> }
          <p class="muted small-text">{{ 'kifaa.sentRef' | t: { ref: s.reference } }}</p>
          <p class="small-text state" [attr.data-s]="s.status">{{ statusKey(s.status) | t }}</p>
        </section>
      } @else if (invalid()) {
        <section class="card done" role="alert">
          <div class="card-head"><span class="badge warn"><app-icon name="shield-alert" [size]="22" /></span>
            <div><h2>{{ 'kifaa.invalid' | t }}</h2><p>{{ invalid() }}</p></div></div>
        </section>
      } @else if (request(); as r) {
        <section class="card tx">
          <app-icon name="store" [size]="20" />
          <div>
            <strong>{{ 'kifaa.for' | t: { ref: r.transactionReference } }}</strong>
            @if (r.supplierName) { <p class="small-text">{{ 'kifaa.supplier' | t: { name: r.supplierName } }}</p> }
            @if (r.expiresAt) { <p class="muted small-text">{{ 'kifaa.expires' | t: { time: i18n.dateTime(r.expiresAt) } }}</p> }
          </div>
        </section>

        <section class="card step">
          <h2><span class="num-badge">1</span>{{ 'proof.step.position' | t }}</h2>
          <app-on-site-position [(position)]="position" titleKey="kifaa.positionTitle" textKey="kifaa.positionText" />
        </section>

        <section class="card step">
          <h2><span class="num-badge">2</span>{{ 'kifaa.step.photo' | t }}</h2>
          @if (shot(); as s) {
            <figure><img [src]="s.url" [alt]="'proof.photoAlt' | t"><figcaption class="muted small-text">{{ 'proof.takenAt' | t: { time: i18n.time(date(s.takenAt)) } }}</figcaption></figure>
            <button type="button" class="btn ghost block" (click)="retake()"><app-icon name="camera" [size]="18" />{{ 'proof.retake' | t }}</button>
          } @else {
            <app-live-camera (taken)="took($event)" />
          }
        </section>

        <section class="card step">
          <h2><span class="num-badge">3</span>{{ 'kifaa.step.send' | t }}</h2>
          <label class="check"><input type="checkbox" [checked]="consent()" (change)="consent.set($any($event.target).checked)"><span>{{ 'kifaa.consent' | t }}</span></label>
          @if (stale()) { <p class="error-text small-text" role="alert">{{ 'proof.stale' | t }}</p> }
          <button type="button" class="btn block" [disabled]="!ready() || busy()" (click)="send()"><app-icon name="send" [size]="18" />{{ (busy() ? 'kifaa.sending' : 'kifaa.send') | t }}</button>
          @if (!position() || !shot()) { <p class="muted small-text">{{ 'kifaa.missing' | t }}</p> }
        </section>
      } @else {
        <section class="card"><p class="muted">{{ 'kifaa.checking' | t }}</p></section>
      }
    </div>`,
  styles: `
    .tx { display: flex; gap: 12px; margin-bottom: 16px; background: var(--primary-soft); border-color: transparent; box-shadow: none; }
    .tx app-icon { color: var(--primary-ink); flex: none; margin-top: 2px; }
    .tx p { margin-top: 3px; }
    .step { margin-bottom: 16px; display: grid; gap: 14px; }
    .step h2 { display: flex; align-items: center; gap: 10px; font-size: 19px; }
    .num-badge { display: inline-grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--primary); color: var(--on-primary); font: 800 14px var(--heading); flex: none; }
    figure { display: grid; gap: 6px; }
    figure img { width: 100%; max-height: 420px; object-fit: cover; border-radius: 14px; border: 1px solid var(--border); }
    .error-text { color: var(--danger); }
    .done { display: grid; gap: 12px; }
    .badge { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 14px; background: var(--primary-soft); color: var(--primary-ink); flex: none; }
    .badge.warn { color: var(--danger); }
    .state { font-weight: 650; }
    .state[data-s="SUSPECT"] { color: var(--danger); }`,
})
export class KifaaArrivalPage implements OnInit {
  protected readonly i18n = inject(I18n);
  private readonly api = inject(Api);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  protected readonly position = signal<LivePosition | null>(null);
  protected readonly shot = signal<LiveShot | null>(null);
  protected readonly consent = signal(false);
  protected readonly busy = signal(false);
  protected readonly request = signal<KifaaRequest | null>(null);
  protected readonly invalid = signal<string | null>(null);
  protected readonly sent = signal<KifaaSent | null>(null);
  protected readonly date = (ms: number): Date => new Date(ms);
  private readonly token = this.route.snapshot.queryParamMap.get('demande') ?? '';
  private readonly now = signal(Date.now());
  private positionAt = 0;
  protected readonly stale = computed(() => {
    const shot = this.shot();
    const now = this.now();
    return (!!shot && now - shot.takenAt > FRESH_MS) || (!!this.position() && now - this.positionAt > FRESH_MS);
  });
  protected readonly ready = computed(() => !!this.position() && !!this.shot() && this.consent() && !this.stale());

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 15_000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      this.release();
    });
    effect(() => {
      this.position();
      this.positionAt = Date.now();
    });
  }

  protected statusKey(s: KifaaSent['status']): 'kifaa.status.CONFIRMED' | 'kifaa.status.REVIEW' | 'kifaa.status.SUSPECT' {
    return `kifaa.status.${s}`;
  }

  ngOnInit(): void {
    void this.check();
  }

  took(shot: LiveShot): void {
    this.release();
    this.shot.set(shot);
    this.now.set(Date.now());
  }

  retake(): void {
    this.release();
    this.shot.set(null);
  }

  async send(): Promise<void> {
    const position = this.position();
    const shot = this.shot();
    this.now.set(Date.now());
    if (!position || !shot || !this.ready()) return;
    const form = new FormData();
    form.append('requestToken', this.token);
    form.append('lat', String(position.lat));
    form.append('lon', String(position.lon));
    form.append('accuracyM', String(position.accuracy));
    form.append('lang', this.i18n.lang());
    form.append('photo', shot.blob, 'photo.jpg');
    this.busy.set(true);
    try {
      this.sent.set(await this.api.form<KifaaSent>('/kifaa/arrivals', form));
      this.release();
      this.shot.set(null);
    } catch (error) {
      const code = ApiError.from(error).code;
      if (code === 'KIFAA_LINK_INVALID' || code === 'KIFAA_DELIVERY_CLOSED') this.invalid.set(this.i18n.error(code));
      else this.toast.error(error);
    } finally {
      this.busy.set(false);
    }
  }

  private async check(): Promise<void> {
    if (!this.token) {
      this.invalid.set(this.i18n.error('KIFAA_LINK_INVALID'));
      return;
    }
    try {
      this.request.set(await this.api.post<KifaaRequest>('/kifaa/arrival-requests/check', { requestToken: this.token }));
    } catch (error) {
      this.invalid.set(this.i18n.error(ApiError.from(error).code));
    }
  }

  private release(): void {
    const shot = this.shot();
    if (shot) URL.revokeObjectURL(shot.url);
  }
}
