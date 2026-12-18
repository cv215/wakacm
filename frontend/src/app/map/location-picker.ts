import { Component, computed, inject, input, model, signal } from '@angular/core';
import { LocationError, currentPosition } from '../core/geolocation';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { LatLon, Place } from '../core/models';
import { Icon } from '../shared/icon';
import { MapView } from './map-view';
import { PlaceSearch } from './place-search';

/** Choix d'une position : GPS, recherche, ou appui sur la carte. */
@Component({
  selector: 'app-location-picker',
  imports: [Icon, MapView, PlaceSearch, TranslatePipe],
  template: `
    <app-place-search [label]="label() || ('picker.label' | t)" [placeholder]="'picker.placeholder' | t" [(value)]="place" (picked)="point.set($event)">
      <button type="button" class="icon-btn bare" (click)="locate()" [disabled]="locating()" [attr.aria-label]="'planner.locate' | t"><app-icon name="locate" /></button>
    </app-place-search>
    @if (error()) { <p class="error-text small-text" role="alert">{{ error() }}</p> }
    <app-map [destination]="marker()" [center]="point()" (mapClick)="point.set({ lat: $event.lat, lon: $event.lon })" />
    <p class="muted small-text">{{ 'picker.hint' | t }}</p>`,
  styles: `
    :host { display: grid; gap: 8px; margin-bottom: 14px; }
    app-map { height: 260px; border-radius: 12px; overflow: hidden; border: 1px solid var(--border); }
    .error-text { color: var(--danger); }`,
})
export class LocationPicker {
  readonly point = model<LatLon | null>(null);
  readonly label = input('');
  private readonly i18n = inject(I18n);
  protected readonly place = signal<Place | null>(null);
  protected readonly locating = signal(false);
  protected readonly error = signal('');
  protected readonly marker = computed(() => {
    const point = this.point();
    return point ? { label: this.i18n.t('picker.selected'), point } : null;
  });

  async locate(): Promise<void> {
    this.locating.set(true);
    this.error.set('');
    try {
      this.point.set(await currentPosition());
    } catch (error) {
      if (!(error instanceof LocationError)) throw error;
      this.error.set(this.i18n.error(error.code));
    } finally {
      this.locating.set(false);
    }
  }
}
