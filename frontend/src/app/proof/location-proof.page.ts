import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { Api, ApiError } from '../core/api';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { LivePosition } from '../core/location.service';
import { LocationProofCreated, MyLocationProof } from '../core/models';
import { ToastService } from '../core/toast.service';
import { OnSitePosition } from '../landmarks/on-site-position';
import { Icon } from '../shared/icon';
import { LiveCamera, LiveShot } from './live-camera';

/** Au-delà, la photo ou la position ne disent plus où se trouve la personne « maintenant ». */
export const FRESH_MS = 3 * 60_000;

/** Message prêt à envoyer avec le lien (KIFAA, WhatsApp, e-mail…). */
export const proofMessage = (text: string, url: string): string => `${text}\n${url}`;

/**
 * Preuve de position : la position GPS du moment et une photo prise à l'instant avec l'appareil photo (jamais
 * importée), réunies dans un lien que la personne envoie à KIFAA pour que ses administrateurs certifient qu'elle y était.
 */
@Component({
  selector: 'app-location-proof',
  imports: [Icon, LiveCamera, OnSitePosition, TranslatePipe],
  template: `
    <div class="page narrow">
      <div class="page-head"><div><h1>{{ 'proof.title' | t }}</h1><p>{{ 'proof.text' | t }}</p></div></div>

      @if (created(); as link) {
        <section class="card done" aria-live="polite">
          <div class="card-head"><span class="badge"><app-icon name="shield-check" [size]="22" /></span><div><h2>{{ 'proof.ready' | t }}</h2><p>{{ 'proof.readyText' | t: { time: i18n.dateTime(link.expiresAt) } }}</p></div></div>
          <label class="link"><span class="sr-only">{{ 'proof.link' | t }}</span><input type="text" readonly [value]="link.url" (focus)="$any($event.target).select()"></label>
          <div class="share">
            <button type="button" class="btn" (click)="copy(link.url)"><app-icon name="copy" [size]="18" />{{ (copied() ? 'proof.copied' : 'proof.copy') | t }}</button>
            @if (canShare) { <button type="button" class="btn ghost" (click)="share(link.url)"><app-icon name="share" [size]="18" />{{ 'proof.share' | t }}</button> }
            <a class="btn ghost" [href]="whatsapp(link.url)" target="_blank" rel="noopener"><app-icon name="send" [size]="18" />WhatsApp</a>
            <a class="btn ghost" [href]="link.url" target="_blank" rel="noopener"><app-icon name="eye" [size]="18" />{{ 'proof.preview' | t }}</a>
          </div>
          <p class="muted small-text">{{ 'proof.kifaaHow' | t }}</p>
          <button type="button" class="btn ghost block" (click)="restart()"><app-icon name="refresh" [size]="18" />{{ 'proof.again' | t }}</button>
        </section>
      } @else {
        <section class="card privacy">
          <app-icon name="lock" [size]="20" />
          <ul>
            <li>{{ 'proof.privacy.what' | t }}</li>
            <li>{{ 'proof.privacy.camera' | t }}</li>
            <li>{{ 'proof.privacy.expiry' | t }}</li>
          </ul>
        </section>

        <section class="card step">
          <h2><span class="num-badge">1</span>{{ 'proof.step.position' | t }}</h2>
          <app-on-site-position [(position)]="position" titleKey="proof.positionTitle" textKey="proof.positionText" />
        </section>

        <section class="card step">
          <h2><span class="num-badge">2</span>{{ 'proof.step.photo' | t }}</h2>
          @if (shot(); as s) {
            <figure><img [src]="s.url" [alt]="'proof.photoAlt' | t"><figcaption class="muted small-text">{{ 'proof.takenAt' | t: { time: i18n.time(date(s.takenAt)) } }}</figcaption></figure>
            <button type="button" class="btn ghost block" (click)="retake()"><app-icon name="camera" [size]="18" />{{ 'proof.retake' | t }}</button>
          } @else {
            <app-live-camera (taken)="took($event)" />
          }
        </section>

        <section class="card step">
          <h2><span class="num-badge">3</span>{{ 'proof.step.send' | t }}</h2>
          <label class="check"><input type="checkbox" [checked]="consent()" (change)="consent.set($any($event.target).checked)"><span>{{ 'proof.consent' | t }}</span></label>
          @if (stale()) { <p class="error-text small-text" role="alert">{{ 'proof.stale' | t }}</p> }
          <button type="button" class="btn block" [disabled]="!ready() || busy()" (click)="send()"><app-icon name="shield-check" [size]="18" />{{ (busy() ? 'proof.sending' : 'proof.send') | t }}</button>
          @if (!position() || !shot()) { <p class="muted small-text">{{ 'proof.missing' | t }}</p> }
        </section>
      }

      @if (mine().length) {
        <h2 class="list-title">{{ 'proof.mine' | t }}</h2>
        <ul class="mine">
          @for (item of mine(); track item.id) {
            <li class="card">
              <div class="grow">
                <strong>{{ item.address || (item.lat.toFixed(5) + ', ' + item.lon.toFixed(5)) }}</strong>
                <p class="muted small-text">{{ i18n.dateTime(item.takenAt) }} · ± {{ i18n.distance(item.accuracyM) }}</p>
                <p class="small-text">
                  <span class="state" [class.on]="item.active">{{ (item.active ? 'proof.active' : 'proof.closed') | t }}</span>
                  {{ (item.views ? 'proof.views' : 'proof.noViews') | t: { count: item.views } }}
                </p>
              </div>
              @if (item.active) { <button type="button" class="btn ghost" (click)="revoke(item)"><app-icon name="trash" [size]="18" />{{ 'proof.revoke' | t }}</button> }
            </li>
          }
        </ul>
      }
    </div>`,
  styles: `
    .privacy { display: flex; gap: 12px; margin-bottom: 16px; background: var(--primary-soft); border-color: transparent; box-shadow: none; }
    .privacy app-icon { color: var(--primary-ink); flex: none; margin-top: 2px; }
    .privacy ul { display: grid; gap: 6px; padding-left: 18px; font-size: 14px; }
    .step { margin-bottom: 16px; display: grid; gap: 14px; }
    .step h2 { display: flex; align-items: center; gap: 10px; font-size: 19px; }
    .num-badge { display: inline-grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--primary); color: var(--on-primary); font: 800 14px var(--heading); flex: none; }
    figure { display: grid; gap: 6px; }
    figure img { width: 100%; max-height: 420px; object-fit: cover; border-radius: 14px; border: 1px solid var(--border); }
    .error-text { color: var(--danger); }
    .done { display: grid; gap: 14px; }
    .badge { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 14px; background: var(--primary-soft); color: var(--primary-ink); flex: none; }
    .link input { width: 100%; font-family: ui-monospace, monospace; font-size: 13px; }
    .share { display: flex; flex-wrap: wrap; gap: 10px; }
    .share .btn { flex: 1 1 150px; }
    .list-title { font-size: 18px; margin: 28px 0 12px; }
    .mine { list-style: none; display: grid; gap: 10px; }
    .mine li { display: flex; align-items: center; gap: 14px; padding: 14px 16px; }
    .mine p { margin-top: 3px; }
    .state { display: inline-block; padding: 1px 8px; margin-right: 6px; border-radius: 99px; background: var(--input); color: var(--muted); font-weight: 650; font-size: 12px; }
    .state.on { background: var(--primary-soft); color: var(--primary-ink); }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    @media (max-width: 640px) { .mine li { flex-wrap: wrap; } .mine li .btn { width: 100%; } }`,
})
export class LocationProofPage implements OnInit {
  protected readonly i18n = inject(I18n);
  private readonly api = inject(Api);
  private readonly toast = inject(ToastService);
  protected readonly position = signal<LivePosition | null>(null);
  protected readonly shot = signal<LiveShot | null>(null);
  protected readonly consent = signal(false);
  protected readonly busy = signal(false);
  protected readonly created = signal<LocationProofCreated | null>(null);
  protected readonly copied = signal(false);
  protected readonly mine = signal<MyLocationProof[]>([]);
  protected readonly date = (ms: number): Date => new Date(ms);
  protected readonly canShare = typeof navigator.share === 'function';
  private readonly now = signal(Date.now());
  /** Heure à laquelle la position a été retenue (le composant ne la donne pas). */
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
    // Chaque nouvelle mesure remet l'horloge à zéro.
    effect(() => {
      this.position();
      this.positionAt = Date.now();
    });
  }

  ngOnInit(): void {
    void this.load();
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
    form.append('lat', String(position.lat));
    form.append('lon', String(position.lon));
    form.append('accuracyM', String(position.accuracy));
    form.append('lang', this.i18n.lang());
    form.append('photo', shot.blob, 'photo.jpg');
    this.busy.set(true);
    try {
      this.created.set(await this.api.form<LocationProofCreated>('/location-proofs', form));
      this.release();
      this.shot.set(null);
      this.position.set(null);
      this.consent.set(false);
      void this.load();
    } catch (error) {
      this.toast.error(error);
    } finally {
      this.busy.set(false);
    }
  }

  async copy(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2500);
    } catch {
      this.toast.info(url);
    }
  }

  async share(url: string): Promise<void> {
    try {
      await navigator.share({ title: this.i18n.t('proof.title'), text: this.i18n.t('proof.message'), url });
    } catch {
      // Partage annulé : rien à signaler.
    }
  }

  whatsapp(url: string): string {
    return 'https://wa.me/?text=' + encodeURIComponent(proofMessage(this.i18n.t('proof.message'), url));
  }

  restart(): void {
    this.created.set(null);
    this.copied.set(false);
  }

  async revoke(item: MyLocationProof): Promise<void> {
    if (!confirm(this.i18n.t('proof.revokeConfirm'))) return;
    try {
      await this.api.delete(`/location-proofs/${item.id}`);
      this.toast.success(this.i18n.t('proof.revoked'));
      void this.load();
    } catch (error) {
      this.toast.error(error);
    }
  }

  private async load(): Promise<void> {
    try {
      this.mine.set(await this.api.get<MyLocationProof[]>('/location-proofs'));
    } catch (error) {
      if (!ApiError.from(error).offline) this.toast.error(error);
    }
  }

  private release(): void {
    const shot = this.shot();
    if (shot) URL.revokeObjectURL(shot.url);
  }
}
