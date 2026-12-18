import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CodePipe, Key, TranslatePipe } from '../core/i18n/i18n.service';
import { BUSINESS_CATEGORIES, Business, LatLon, Page, TouristPlace } from '../core/models';
import { LocationPicker } from '../map/location-picker';
import { Icon } from '../shared/icon';
import { Modal } from '../shared/modal';
import { Pager } from '../shared/pager';
import { AdminBase } from './admin-base';

type Kind = 'businesses' | 'tourist-places';
type Field = 'name' | 'description' | 'address' | 'city' | 'phone' | 'openingHours' | 'services';
interface Edit { kind: Kind; id: number | null; category: string; values: Record<Field, string> }

@Component({
  selector: 'app-admin-businesses',
  imports: [CodePipe, FormsModule, Icon, LocationPicker, Modal, Pager, TranslatePipe],
  template: `
    <div class="page-head"><div><h1>{{ 'admin.businesses' | t }}</h1><p>{{ 'admin.businessesText' | t }}</p></div><button type="button" class="btn" (click)="edit()"><app-icon name="plus" [size]="18" />{{ 'common.add' | t }}</button></div>
    <div class="chips"><button type="button" class="chip" [attr.aria-pressed]="kind() === 'businesses'" (click)="choose('businesses')">{{ 'nav.businesses' | t }}</button><button type="button" class="chip" [attr.aria-pressed]="kind() === 'tourist-places'" (click)="choose('tourist-places')">{{ 'nav.tourism' | t }}</button></div>
    @if (page(); as p) {
      <ul class="list mt">@for (item of p.items; track item.id) {
        <li><div class="grow"><strong>{{ item.name }}</strong><p class="muted small-text">{{ asBusiness(item)?.category ?? 'TOURISM' | code: 'category' }}{{ item.city ? ' · ' + item.city : '' }} · {{ 'admin.photoCount' | t: { n: photoCount(item) } }}</p></div>
          <label class="btn ghost small"><app-icon name="camera" [size]="17" />{{ 'admin.addPhoto' | t }}<input #file type="file" class="sr-only" accept="image/jpeg,image/png" (change)="upload(item.id, file)"></label>
          <button type="button" class="btn ghost small" (click)="edit(item)">{{ 'common.edit' | t }}</button><button type="button" class="icon-btn" (click)="remove(item.id)" [attr.aria-label]="('common.delete' | t) + ' ' + item.name"><app-icon name="trash" [size]="17" /></button></li>
      } @empty { <li class="muted">{{ 'admin.nothingHere' | t }}</li> }</ul><app-pager [page]="p" (go)="load($event)" />
    }
    @if (editing(); as e) {
      <app-modal [heading]="(e.id ? 'common.edit' : 'common.add') | t" [width]="640" (closed)="editing.set(null)">
        <form (ngSubmit)="save()">
          @if (e.kind === 'businesses') { <label class="field"><span>{{ 'common.category' | t }}</span><select name="category" [(ngModel)]="e.category">@for (c of categories; track c) { <option [value]="c">{{ c | code: 'category' }}</option> }</select></label> }
          @for (field of fields(e.kind); track field.name) {
            <label class="field"><span>{{ field.label | t }}</span>@if (field.name === 'description') { <textarea [name]="field.name" [(ngModel)]="e.values[field.name]" maxlength="2000"></textarea> } @else { <input type="text" [name]="field.name" [(ngModel)]="e.values[field.name]" [maxlength]="field.max"> }</label>
          }
          <app-location-picker [(point)]="point" /><button class="btn block" [disabled]="busy() || !point() || !e.values.name || (e.kind === 'tourist-places' && !e.values.description)">{{ 'common.save' | t }}</button>
        </form></app-modal>
    }`,
})
export class AdminBusinessesPage extends AdminBase {
  protected readonly categories = BUSINESS_CATEGORIES;
  protected readonly kind = signal<Kind>('businesses');
  protected readonly page = signal<Page<Business | TouristPlace> | null>(null);
  protected readonly editing = signal<Edit | null>(null);
  protected readonly point = signal<LatLon | null>(null);
  private readonly all: { name: Field; label: Key; max: number }[] = [
    { name: 'name', label: 'landmark.name', max: 150 }, { name: 'description', label: 'common.description', max: 2000 },
    { name: 'city', label: 'common.city', max: 100 }, { name: 'address', label: 'businesses.address', max: 255 },
    { name: 'phone', label: 'auth.phone', max: 30 }, { name: 'openingHours', label: 'businesses.hours', max: 255 },
    { name: 'services', label: 'businesses.services', max: 500 },
  ];

  constructor() {
    super();
    void this.load(0);
  }

  fields(kind: Kind) {
    return kind === 'businesses' ? this.all : this.all.slice(0, 3);
  }

  asBusiness(item: Business | TouristPlace): Business | null {
    return 'photoIds' in item ? item : null;
  }

  photoCount(item: Business | TouristPlace): number {
    return 'photoIds' in item ? item.photoIds.length : Number(item.hasPhoto);
  }

  choose(kind: Kind): void {
    this.kind.set(kind);
    void this.load(0);
  }

  load(page: number): Promise<void> {
    return this.run(async () => this.page.set(await this.api.get<Page<Business | TouristPlace>>(`/${this.kind()}`, { page })));
  }

  edit(item?: Business | TouristPlace): void {
    const source = (item ?? {}) as Partial<Record<Field, string>>;
    this.point.set(item ? { lat: item.lat, lon: item.lon } : null);
    this.editing.set({
      kind: this.kind(), id: item?.id ?? null, category: (item && this.asBusiness(item)?.category) || 'RESTAURANT',
      values: Object.fromEntries(this.all.map(({ name }) => [name, source[name] ?? ''])) as Record<Field, string>,
    });
  }

  save(): Promise<void> {
    const { kind, id, category, values } = this.editing()!;
    return this.run(async () => {
      const filled = Object.fromEntries(this.fields(kind).map(({ name }) => [name, values[name].trim() || null]));
      const body = { ...filled, ...this.point()!, ...(kind === 'businesses' ? { category } : {}) };
      await (id ? this.api.put(`/admin/${kind}/${id}`, body) : this.api.post(`/admin/${kind}`, body));
      this.editing.set(null);
      await this.load(this.page()?.page ?? 0);
    }, this.i18n.t('common.saved'));
  }

  upload(id: number, input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    if (!file) return Promise.resolve();
    return this.run(async () => {
      await this.api.upload(`/admin/${this.kind()}/${id}/${this.kind() === 'businesses' ? 'photos' : 'photo'}`, file);
      await this.load(this.page()!.page);
    }, this.i18n.t('common.saved'));
  }

  remove(id: number): Promise<void> {
    return this.run(async () => {
      await this.api.delete(`/admin/${this.kind()}/${id}`);
      await this.load(this.page()?.page ?? 0);
    }, this.i18n.t('common.saved'));
  }
}
