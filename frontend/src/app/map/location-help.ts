import { Component, computed, inject, input, output } from '@angular/core';
import { I18n, Key, TranslatePipe } from '../core/i18n/i18n.service';
import { Denial, LocationService } from '../core/location.service';
import { LocationErrorCode } from '../core/geolocation';
import { Icon } from '../shared/icon';

export type Browser = 'android' | 'samsung' | 'ios' | 'desktop';

export function browserOf(ua = navigator.userAgent): Browser {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/SamsungBrowser/i.test(ua)) return 'samsung';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

/** Étapes à suivre selon la cause du refus et le navigateur. */
export function helpSteps(denial: Denial | null, browser: Browser): Key[] {
  if (denial === 'inapp') return ['locHelp.inapp.1', 'locHelp.inapp.2'];
  if (denial === 'dismissed') return ['locHelp.dismissed.1'];
  if (denial === 'device') {
    if (browser === 'ios') return ['locHelp.device.ios.1', 'locHelp.device.ios.2', 'locHelp.back'];
    if (browser === 'desktop') return ['locHelp.device.desktop.1', 'locHelp.back'];
    return ['locHelp.device.android.1', browser === 'samsung' ? 'locHelp.device.samsung.2' : 'locHelp.device.android.2', 'locHelp.back'];
  }
  return [`locHelp.site.${browser}.1` as Key, `locHelp.site.${browser}.2` as Key, 'locHelp.back'];
}

/**
 * Encart affiché quand la position n'arrive pas : une phrase courte, le bouton « Réessayer » et, au besoin,
 * les étapes précises pour débloquer la position sur ce téléphone et ce navigateur. Pas d'animation.
 */
@Component({
  selector: 'app-location-help',
  imports: [Icon, TranslatePipe],
  template: `
    <div class="help" role="alert">
      <div class="top">
        <span class="ico"><app-icon [name]="code() === 'GPS_DENIED' ? 'lock' : 'warning'" [size]="18" /></span>
        <p class="title">{{ title() | t }}</p>
      </div>
      @if (code() === 'GPS_DENIED') {
        <details [open]="denial() !== 'dismissed'">
          <summary>{{ 'locHelp.how' | t }}<app-icon name="chevron" [size]="16" /></summary>
          <ol>@for (step of steps(); track step) { <li>{{ step | t: { site: site } }}</li> }</ol>
        </details>
      } @else if (message()) {
        <p class="text">{{ message() }}</p>
      }
      <div class="actions">
        <button type="button" class="again" (click)="retry.emit()"><app-icon name="locate" [size]="17" />{{ 'nav.retryGps' | t }}</button>
        <span class="or">{{ 'locHelp.orType' | t }}</span>
      </div>
    </div>`,
  styles: `
    :host { display: block; margin-top: 8px; }
    .help { border: 1px solid color-mix(in srgb, #d39a2a 45%, var(--border)); border-radius: 14px; background: color-mix(in srgb, #fcd116 9%, var(--card)); overflow: hidden; }
    .top { display: flex; align-items: center; gap: 10px; padding: 10px 12px 0; }
    .ico { display: grid; place-items: center; width: 32px; height: 32px; flex: none; border-radius: 10px; background: color-mix(in srgb, #fcd116 30%, var(--card)); color: #8a5a00; }
    :host-context([data-theme='dark']) .ico { color: #fcd116; }
    .title { margin: 0; font-weight: 750; font-size: 14.5px; line-height: 1.3; }
    .text { margin: 6px 12px 0; font-size: 14px; color: var(--muted); line-height: 1.45; }
    details { margin: 4px 12px 0; }
    summary { display: inline-flex; align-items: center; gap: 4px; min-height: 34px; color: var(--primary-ink); font-weight: 700; font-size: 14px; cursor: pointer; list-style: none; }
    summary::-webkit-details-marker { display: none; }
    details[open] summary app-icon { rotate: 90deg; }
    ol { margin: 0; padding: 0; list-style: none; counter-reset: step; display: grid; gap: 6px; }
    li { position: relative; padding-left: 30px; font-size: 13.5px; line-height: 1.4; counter-increment: step; overflow-wrap: anywhere; }
    li::before { content: counter(step); position: absolute; left: 0; top: 0; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: var(--primary-soft); color: var(--primary-ink); font-size: 12px; font-weight: 800; }
    .actions { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 12px; margin-top: 10px; padding: 8px 12px; border-top: 1px solid color-mix(in srgb, #d39a2a 25%, var(--border)); }
    .again { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 14px; border: 1px solid var(--primary-ink); border-radius: 10px; background: var(--card); color: var(--primary-ink); font-weight: 700; font-size: 14px; cursor: pointer; }
    .again:hover { background: var(--primary-soft); }
    .or { color: var(--muted); font-size: 13px; }
    @media (max-width: 380px) { .again { flex: 1; justify-content: center; } .or { width: 100%; text-align: center; } }`,
})
export class LocationHelp {
  private readonly location = inject(LocationService);
  private readonly i18n = inject(I18n);
  readonly code = input<LocationErrorCode | 'OUTSIDE_COVERAGE'>('GPS_UNAVAILABLE');
  readonly retry = output<void>();
  protected readonly site = location.host;
  protected readonly denial = this.location.denial;
  private readonly browser = browserOf();
  protected readonly steps = computed(() => helpSteps(this.denial(), this.browser));
  protected readonly title = computed<Key>(() => {
    if (this.code() !== 'GPS_DENIED') return this.code() === 'OUTSIDE_COVERAGE' ? 'locHelp.title.outside' : 'locHelp.title.notFound';
    return `locHelp.title.${this.denial() ?? 'site'}` as Key;
  });
  protected readonly message = computed(() => this.i18n.error(this.code()));
}
