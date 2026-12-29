import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { City, LatLon, Neighborhood, Region } from '../core/models';
import { LocationPicker } from '../map/location-picker';
import { Icon } from '../shared/icon';
import { Modal } from '../shared/modal';
import { AdminBase } from './admin-base';

interface Edit { kind: 'cities' | 'neighborhoods'; id: number | null; name: string; parentId: number }

@Component({
  selector: 'app-admin-geography',
  imports: [FormsModule, Icon, LocationPicker, Modal, TranslatePipe],
  template: `
    <div class="page-head"><div><h1>{{ 'admin.geography' | t }}</h1><p>{{ 'admin.geographyText' | t }}</p></div></div>
    <label class="field region"><span>{{ 'common.region' | t }}</span><select [ngModel]="regionId()" (ngModelChange)="selectRegion($event)">@for (region of regions(); track region.id) { <option [ngValue]="region.id">{{ region.name }}</option> }</select>@if (region(); as r) { <small>{{ r.departments.join(', ') }}</small> }</label>
    <div class="grid cols-2">
      <section class="card"><div class="hrow between"><h2>{{ 'admin.citiesTitle' | t }}</h2><button type="button" class="btn small" (click)="edit('cities')"><app-icon name="plus" [size]="17" />{{ 'common.add' | t }}</button></div>
        <ul class="list mt">@for (city of visibleCities(); track city.id) { <li [class.on]="city.id === cityId()"><button type="button" class="link grow name" (click)="selectCity(city.id)">{{ city.name }}</button><button type="button" class="btn ghost small" (click)="edit('cities', city)">{{ 'common.edit' | t }}</button><button type="button" class="icon-btn" (click)="remove('cities', city)" [attr.aria-label]="('common.delete' | t) + ' ' + city.name"><app-icon name="trash" [size]="17" /></button></li> } @empty { <li class="muted">{{ 'admin.nothingHere' | t }}</li> }</ul></section>
      <section class="card"><div class="hrow between"><h2>{{ 'admin.neighborhoods' | t }}</h2><button type="button" class="btn small" [disabled]="!cityId()" (click)="edit('neighborhoods')"><app-icon name="plus" [size]="17" />{{ 'common.add' | t }}</button></div>
        <ul class="list mt">@for (item of neighborhoods(); track item.id) { <li><strong class="grow">{{ item.name }}</strong><button type="button" class="btn ghost small" (click)="edit('neighborhoods', item)">{{ 'common.edit' | t }}</button><button type="button" class="icon-btn" (click)="remove('neighborhoods', item)" [attr.aria-label]="('common.delete' | t) + ' ' + item.name"><app-icon name="trash" [size]="17" /></button></li> } @empty { <li class="muted">{{ (cityId() ? 'admin.nothingHere' : 'admin.chooseCity') | t }}</li> }</ul></section>
    </div>
    @if (editing(); as e) {
      <app-modal [heading]="(e.kind === 'cities' ? 'common.city' : 'admin.neighborhood') | t" [width]="560" (closed)="editing.set(null)">
        <form (ngSubmit)="save()"><label class="field"><span>{{ 'landmark.name' | t }}</span><input type="text" name="name" [(ngModel)]="e.name" maxlength="100" required></label><app-location-picker [(point)]="point" /><button class="btn block" [disabled]="busy() || !e.name || !point()">{{ 'common.save' | t }}</button></form></app-modal>
    }`,
  styles: `.region { max-width: 560px; } .name { justify-content: flex-start; } li.on { border-color: var(--primary-ink) !important; } li { flex-wrap: nowrap !important; padding: 8px 12px !important; }`,
})
export class AdminGeographyPage extends AdminBase {
  protected readonly regions = signal<Region[]>([]);
  protected readonly cities = signal<City[]>([]);
  protected readonly neighborhoods = signal<Neighborhood[]>([]);
  protected readonly regionId = signal<number | null>(null);
  protected readonly cityId = signal<number | null>(null);
  protected readonly editing = signal<Edit | null>(null);
  protected readonly point = signal<LatLon | null>(null);
  protected readonly region = computed(() => this.regions().find((r) => r.id === this.regionId()));
  protected readonly visibleCities = computed(() => this.cities().filter((c) => c.regionId === this.regionId()));

  constructor() {
    super();
    void this.run(async () => {
      const [regions, cities] = await Promise.all([this.api.get<Region[]>('/geography/regions'), this.api.get<City[]>('/geography/cities')]);
      this.regions.set(regions);
      this.cities.set(cities);
      this.selectRegion(regions[0].id);
    });
  }

  selectRegion(id: number): void {
    this.regionId.set(id);
    this.cityId.set(null);
    this.neighborhoods.set([]);
  }

  selectCity(id: number): Promise<void> {
    this.cityId.set(id);
    return this.run(async () => this.neighborhoods.set(await this.api.get<Neighborhood[]>('/geography/neighborhoods', { cityId: id })));
  }

  edit(kind: Edit['kind'], item?: City | Neighborhood): void {
    this.point.set(item ? { lat: item.lat, lon: item.lon } : null);
    this.editing.set({ kind, id: item?.id ?? null, name: item?.name ?? '', parentId: (kind === 'cities' ? this.regionId() : this.cityId())! });
  }

  save(): Promise<void> {
    const { kind, id, name, parentId } = this.editing()!;
    return this.run(async () => {
      const body = { name, parentId, ...this.point()! };
      await (id ? this.api.put(`/admin/geography/${kind}/${id}`, body) : this.api.post(`/admin/geography/${kind}`, body));
      this.editing.set(null);
      await this.reload(kind);
    }, this.i18n.t('common.saved'));
  }

  remove(kind: Edit['kind'], item: City | Neighborhood): Promise<void> {
    return this.run(async () => {
      await this.api.delete(`/admin/geography/${kind}/${item.id}`);
      if (item.id === this.cityId() && kind === 'cities') this.cityId.set(null);
      await this.reload(kind);
    }, this.i18n.t('common.saved'));
  }

  private async reload(kind: Edit['kind']): Promise<void> {
    if (kind === 'cities') this.cities.set(await this.api.get<City[]>('/geography/cities'));
    else await this.selectCity(this.cityId()!);
  }
}
