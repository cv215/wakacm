import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../core/api';
import { FeatureService } from '../core/feature.service';
import { CodePipe, I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { City, Region } from '../core/models';
import { ToastService } from '../core/toast.service';
import { PlannerStore, SavedRoutes } from '../routing/planner.store';
import { Icon, MODE_ICONS } from '../shared/icon';
import { Modal } from '../shared/modal';
import { Bounds } from './geo';
import { MapView } from './map-view';
import { OfflineMaps, ROUTES_ZONE } from './offline-maps';
import { deleteZone, downloadZone, planDownload } from './offline-tiles';

type Scope = 'city' | 'region' | 'custom';

const CITY_HALF_SIDE_DEG = 0.11;
const REGION_MARGIN_DEG = 0.6;

@Component({
  selector: 'app-offline',
  imports: [CodePipe, FormsModule, Icon, MapView, Modal, TranslatePipe],
  template: `
    <div class="page">
      <div class="page-head"><div><h1>{{ 'nav.offline' | t }}</h1><p>{{ 'offline.text' | t }}</p></div></div>
      <div class="layout">
        <div class="grid">
          <section class="card">
            <h2>{{ 'offline.download' | t }}</h2>
            <div class="chips mt">@for (item of scopes; track item) { <button type="button" class="chip" [attr.aria-pressed]="scope() === item" (click)="scope.set(item)">{{ item | code: 'offline.scope' }}</button> }</div>
            <div class="mt">
              @switch (scope()) {
                @case ('city') { <label class="field"><span>{{ 'common.city' | t }}</span><select [ngModel]="cityId()" (ngModelChange)="cityId.set($event)">@for (city of cities(); track city.id) { <option [ngValue]="city.id">{{ city.name }}</option> }</select></label> }
                @case ('region') { <label class="field"><span>{{ 'common.region' | t }}</span><select [ngModel]="regionId()" (ngModelChange)="regionId.set($event)">@for (region of regions(); track region.id) { <option [ngValue]="region.id">{{ region.name }}</option> }</select></label> }
                @case ('custom') { <p class="notice small-text">{{ 'offline.customHint' | t }}</p> }
              }
            </div>
            @if (plan(); as p) { <p class="muted small-text mt">{{ 'offline.estimate' | t: { tiles: p.tiles.length, size: size(p.tiles.length * 18000) } }} {{ (p.maxZoom >= 14 ? 'offline.fullDetail' : 'offline.partialDetail') | t }}</p> }
            @if (progress(); as value) {
              <div class="mt"><progress [value]="value.done" [max]="value.total" [attr.aria-label]="'offline.progress' | t"></progress><div class="hrow between"><span class="num muted">{{ value.done }} / {{ value.total }}</span><button type="button" class="link" (click)="abort?.abort()">{{ 'common.cancel' | t }}</button></div></div>
            } @else { <button type="button" class="btn block mt" [disabled]="!bounds()" (click)="download()"><app-icon name="download" [size]="18" />{{ 'offline.start' | t }}</button> }
          </section>
          <section class="card"><h2>{{ 'offline.zones' | t }}</h2>
            <label class="check mt"><input type="checkbox" [checked]="offline.automatic()" (change)="offline.setAutomatic($any($event.target).checked)"><span>{{ 'offline.auto' | t }}<small class="muted auto">{{ 'offline.autoHint' | t }}</small></span></label>
            <ul class="list mt">@for (zone of offline.zones(); track zone.id) { <li><div class="grow"><strong>{{ zone.id === routesZone ? ('offline.routeMaps' | t) : zone.name }}</strong><p class="muted small-text">{{ size(zone.bytes) }} · {{ i18n.dateTime(zone.savedAt) }}</p></div><button type="button" class="icon-btn" (click)="removing.set({ id: zone.id, name: zone.id === routesZone ? i18n.t('offline.routeMaps') : zone.name })" [attr.aria-label]="('common.delete' | t) + ' ' + (zone.name || ('offline.routeMaps' | t))"><app-icon name="trash" [size]="18" /></button></li> } @empty { <li class="muted">{{ 'offline.noZone' | t }}</li> }</ul>
            <h2 class="mt2">{{ 'offline.routes' | t }}</h2><p class="muted small-text">{{ 'offline.routesText' | t }}</p>
            <ul class="list mt">@for (item of saved; track $index) { <li><app-icon [name]="icons[item.routes[0].mode]" /><div class="grow"><strong>{{ placeLabel(item.routes[0].origin.label) }} → {{ placeLabel(item.routes[0].destination.label) }}</strong><p class="muted small-text">{{ i18n.distance(item.routes[0].distanceM) }} · {{ i18n.dateTime(item.savedAt) }}</p></div><button type="button" class="btn ghost small" (click)="open(item)">{{ 'offline.open' | t }}</button></li> } @empty { <li class="muted">{{ 'offline.noRoute' | t }}</li> }</ul>
          </section>
        </div>
        <section class="card map"><app-map [center]="center()" (moved)="view.set({ south: $event.getSouth(), west: $event.getWest(), north: $event.getNorth(), east: $event.getEast() })" /></section>
      </div>
      <p class="notice mt"><app-icon name="help" />{{ 'offline.limits' | t }}</p>
    </div>
    @if (removing(); as zone) {
      <app-modal [heading]="'common.delete' | t" (closed)="removing.set(null)"><p class="muted">{{ 'offline.removeConfirm' | t: { name: zone.name } }}</p><button type="button" class="btn danger block mt" (click)="confirmRemove(zone.id)">{{ 'common.delete' | t }}</button></app-modal>
    }`,
  styles: `
    .layout { display: grid; grid-template-columns: minmax(340px, 440px) minmax(0, 1fr); gap: 20px; align-items: start; }
    .map { padding: 0; overflow: hidden; height: 560px; } app-map { height: 100%; }
    .auto { display: block; }
    progress { width: 100%; height: 10px; accent-color: var(--primary-ink); } .mt2 { margin-top: 28px; }
    @media (max-width: 1000px) { .layout { grid-template-columns: minmax(0, 1fr); } .map { height: 340px; } }`,
})
export class OfflinePage {
  protected readonly i18n = inject(I18n);
  /** Zone dont la suppression attend une confirmation. */
  protected readonly removing = signal<{ id: string; name: string } | null>(null);
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly planner = inject(PlannerStore);
  private readonly router = inject(Router);
  private readonly maxTiles = inject(FeatureService).config('OFFLINE_MAPS', 'maxTiles', 3000);
  protected readonly icons = MODE_ICONS;
  protected readonly scopes: Scope[] = ['city', 'region', 'custom'];
  protected readonly scope = signal<Scope>('city');
  protected readonly cities = signal<City[]>([]);
  protected readonly regions = signal<Region[]>([]);
  protected readonly cityId = signal<number | null>(null);
  protected readonly regionId = signal<number | null>(null);
  protected readonly view = signal<Bounds | null>(null);
  protected readonly offline = inject(OfflineMaps);
  protected readonly routesZone = ROUTES_ZONE;
  protected readonly progress = signal<{ done: number; total: number } | null>(null);
  protected readonly saved = this.planner.saved();
  protected abort?: AbortController;

  protected readonly center = computed(() => {
    const city = this.scope() === 'region' ? this.cities().find((c) => c.regionId === this.regionId()) : this.cities().find((c) => c.id === this.cityId());
    return city ? { lat: city.lat, lon: city.lon } : null;
  });
  protected readonly bounds = computed<Bounds | null>(() => {
    if (this.scope() === 'custom') return this.view();
    const cities = this.scope() === 'city' ? this.cities().filter((c) => c.id === this.cityId()) : this.cities().filter((c) => c.regionId === this.regionId());
    if (!cities.length) return null;
    const margin = this.scope() === 'city' ? CITY_HALF_SIDE_DEG : REGION_MARGIN_DEG;
    return {
      south: Math.min(...cities.map((c) => c.lat)) - margin, north: Math.max(...cities.map((c) => c.lat)) + margin,
      west: Math.min(...cities.map((c) => c.lon)) - margin, east: Math.max(...cities.map((c) => c.lon)) + margin,
    };
  });
  protected readonly plan = computed(() => {
    const bounds = this.bounds();
    return bounds ? planDownload(bounds, this.maxTiles) : null;
  });

  constructor() {
    void this.load();
  }

  async download(): Promise<void> {
    const bounds = this.bounds()!;
    const id = crypto.randomUUID();
    const name = this.zoneName();
    this.abort = new AbortController();
    this.progress.set({ done: 0, total: this.plan()!.tiles.length });
    try {
      await navigator.storage?.persist?.();
      const result = await downloadZone(id, bounds, this.maxTiles, this.abort.signal, (done, total) => this.progress.set({ done, total }));
      this.offline.add({ id, name, bounds, ...result, savedAt: new Date().toISOString() });
      this.toasts.success(this.i18n.t('offline.done', { name }));
      await this.api.post('/offline-maps', { name, ...bounds, tileCount: Math.max(1, result.tiles) }).catch(() => undefined);
    } catch {
      const cancelled = this.abort.signal.aborted;
      this.abort.abort();
      await deleteZone(id);
      if (!cancelled) this.toasts.info(this.i18n.t('offline.failed'));
    } finally {
      this.progress.set(null);
    }
  }

  async confirmRemove(id: string): Promise<void> {
    this.removing.set(null);
    await this.offline.remove(id);
  }

  /** « Ma position » est enregistrée dans la langue du moment : on l'affiche dans la langue actuelle. */
  placeLabel(label: string): string {
    return ['Ma position', 'My position'].includes(label.trim()) ? this.i18n.t('planner.myPosition') : label;
  }

  open(item: SavedRoutes): void {
    this.planner.openSaved(item);
    void this.router.navigateByUrl('/planificateur');
  }

  size(bytes: number): string {
    return `${Math.max(1, Math.round(bytes / 1e6))} ${this.i18n.lang() === 'fr' ? 'Mo' : 'MB'}`;
  }

  private zoneName(): string {
    if (this.scope() === 'city') return this.cities().find((c) => c.id === this.cityId())!.name;
    if (this.scope() === 'region') return this.regions().find((r) => r.id === this.regionId())!.name;
    return this.i18n.t('offline.customName', { date: this.i18n.dateTime(new Date()) });
  }

  private async load(): Promise<void> {
    try {
      const [cities, regions] = await Promise.all([this.api.get<City[]>('/geography/cities'), this.api.get<Region[]>('/geography/regions')]);
      this.cities.set(cities);
      this.regions.set(regions);
      this.cityId.set(cities.find((city) => city.name === 'Yaoundé')?.id ?? cities[0]?.id ?? null);
      this.regionId.set(regions[0]?.id ?? null);
    } catch (error) {
      this.toasts.error(error);
    }
  }
}
