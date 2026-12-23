import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { LivePosition } from '../core/location.service';
import { Landmark } from '../core/models';
import { PlaceCategories } from '../core/place-categories';
import { HoursField } from '../shared/hours-field';
import { PhotoField } from '../shared/photo-field';
import { OnSitePosition } from './on-site-position';

interface Area { city: string; neighborhood: string; nearby: string[] }
export interface AddressInput { name: string; localNames: string[]; category: string; description: string; neighborhood?: string; sector?: string; lat: number; lon: number; accuracyM: number; openingTime?: string; closingTime?: string }
export interface AddressSubmission { place: AddressInput; photo: File | null }

/**
 * Ajout d'une adresse par un utilisateur : le GPS donne le point, le quartier et la ville ; il ne reste que le nom.
 * Tout lieu autre qu'un domicile (pharmacie, supermarché…) demande ses heures d'ouverture et de fermeture.
 */
@Component({
  selector: 'app-address-form',
  imports: [CodePipe, FormsModule, HoursField, OnSitePosition, PhotoField, TranslatePipe],
  template: `
    @if (!initial() || needPosition()) { <app-on-site-position [(position)]="position" /> }
    @if (position()) {
      <form (ngSubmit)="submit()">
        @if (area(); as a) {
          <dl class="area">
            <div><dt>{{ 'landmark.neighborhood' | t }}</dt><dd>{{ neighborhood() }}</dd></div>
            <div><dt>{{ 'common.city' | t }}</dt><dd>{{ a.city }}</dd></div>
          </dl>
          @if (choosing()) {
            <label class="field"><span>{{ 'address.chooseNeighborhood' | t }}</span><select name="neighborhood" [ngModel]="neighborhood()" (ngModelChange)="neighborhood.set($event)">@for (name of a.nearby; track name) { <option [value]="name">{{ name }}</option> }</select></label>
          } @else if (a.nearby.length > 1) { <button type="button" class="link change" (click)="choosing.set(true)">{{ 'address.otherNeighborhood' | t }}</button> }
        } @else { <p class="muted small-text area-wait" role="status">{{ (failed() ? 'address.areaLater' : 'address.areaLoading') | t }}</p> }
        <label class="field"><span>{{ 'address.sector' | t }}</span><input type="text" name="sector" [ngModel]="sector()" (ngModelChange)="sector.set($event)" maxlength="100" autocomplete="off" [placeholder]="'address.sectorPlaceholder' | t"><small>{{ 'address.sectorHint' | t }}</small></label>
        <label class="field"><span>{{ 'address.name' | t }}</span><input type="text" name="name" [ngModel]="name()" (ngModelChange)="name.set($event)" maxlength="150" autocomplete="off" required [placeholder]="'address.namePlaceholder' | t" [attr.aria-invalid]="tried() && !name().trim()"></label>
        @if (preview(); as address) { <div class="preview" aria-live="polite"><span class="small-text">{{ 'address.preview' | t }}</span><strong>{{ address }}</strong></div> }
        <label class="field"><span>{{ 'address.kind' | t }}</span><select name="category" [ngModel]="category()" (ngModelChange)="category.set($event)">@for (c of categories(); track c) { <option [value]="c">{{ c | code: 'category' }}</option> }</select></label>
        @if (needsHours()) { <app-hours-field [(opening)]="opening" [(closing)]="closing" [invalid]="tried() && !hoursGiven()" /> }
        <app-photo-field [(photo)]="photo" />
        @if (tried() && photoRequired() && !photo()) { <p class="error-text small-text" role="alert">{{ 'fix.photoMissing' | t }}</p> }
        <details><summary>{{ 'address.more' | t }}</summary>
          <label class="field"><span>{{ 'landmark.localNames' | t }}</span><input type="text" name="localNames" [(ngModel)]="localNames"><small>{{ 'landmark.localNamesHint' | t }}</small></label>
          <label class="field"><span>{{ 'common.description' | t }}</span><textarea name="description" [(ngModel)]="description" maxlength="1000"></textarea></label>
        </details>
        @if (tried() && !name().trim()) { <p class="error-text small-text" role="alert">{{ 'address.nameMissing' | t }}</p> }
        <button class="btn block" [disabled]="busy()">{{ (initial() ? 'fix.send' : 'address.send') | t }}</button>
      </form>
    }`,
  styles: `
    .area { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 0 0 8px; }
    .area div { padding: 10px 14px; border-radius: 12px; background: var(--input); min-width: 0; }
    dt { font-size: 13px; color: var(--muted); } dd { margin: 2px 0 0; font-weight: 700; overflow-wrap: anywhere; }
    .change, .area-wait { margin-bottom: 14px; }
    .preview { display: grid; gap: 4px; padding: 12px 14px; margin-bottom: 14px; border-radius: 12px; border: 1px dashed var(--primary-ink); background: var(--primary-soft); overflow-wrap: anywhere; }
    .preview strong { font-size: 17px; }
    details { margin: 4px 0 14px; } summary { cursor: pointer; font-weight: 650; padding: 10px 0; }
    [aria-invalid='true'] { border-color: var(--danger); } .error-text { color: var(--danger); margin-bottom: 10px; }`,
})
export class AddressForm {
  readonly busy = input(false);
  readonly saved = output<AddressSubmission>();
  /** Correction d'une adresse « à corriger » : le formulaire part de ses valeurs. */
  readonly initial = input<Landmark | null>(null);
  /** La position est en cause : un nouveau point doit être pris sur place ; sinon l'ancien est gardé. */
  readonly needPosition = input(true);
  /** La photo est en cause : une nouvelle est demandée. */
  readonly photoRequired = input(false);
  private readonly kinds = inject(PlaceCategories);
  /** Domicile et commerce d'abord ; les catégories ajoutées par l'administration suivent, la catégorie actuelle reste choisie. */
  protected readonly categories = computed(() => {
    const codes = this.kinds.codes().filter((c) => c !== 'HOME' && c !== 'SHOP');
    const current = this.initial()?.category;
    return ['HOME', 'SHOP', ...codes, ...(current && current !== 'HOME' && current !== 'SHOP' && !codes.includes(current) ? [current] : [])];
  });
  protected readonly position = signal<LivePosition | null>(null);
  protected readonly area = signal<Area | null>(null);
  protected readonly failed = signal(false);
  protected readonly neighborhood = signal('');
  protected readonly choosing = signal(false);
  protected readonly name = signal('');
  protected readonly sector = signal('');
  protected readonly photo = signal<File | null>(null);
  protected readonly tried = signal(false);
  protected readonly category = signal('HOME');
  protected readonly opening = signal('');
  protected readonly closing = signal('');
  /** Seul un domicile n'a pas d'horaires. */
  protected readonly needsHours = computed(() => this.category() !== 'HOME');
  protected readonly hoursGiven = computed(() => !!this.opening() && !!this.closing());
  protected localNames = '';
  protected description = '';
  private readonly api = inject(Api);
  protected readonly preview = computed(() => {
    const area = this.area();
    const name = this.name().trim();
    return area && name ? [...new Set([name, this.neighborhood(), this.sector().trim(), area.city].filter(Boolean))].join(', ') : '';
  });

  constructor() {
    void this.kinds.load();
    effect(() => {
      const place = this.initial();
      if (!place) return;
      untracked(() => {
        this.name.set(place.name);
        this.sector.set(place.sector ?? '');
        this.category.set(place.category);
        this.opening.set(place.openingTime ?? '');
        this.closing.set(place.closingTime ?? '');
        this.localNames = place.localNames.join(', ');
        this.description = place.description ?? '';
        if (!this.needPosition()) this.position.set({ lat: place.lat, lon: place.lon, accuracy: place.accuracyM ?? 0 });
      });
    });
    effect(() => {
      const position = this.position();
      this.area.set(null);
      this.failed.set(false);
      this.choosing.set(false);
      if (position) void this.locate(position);
    });
  }

  submit(): void {
    this.tried.set(true);
    const position = this.position();
    const name = this.name().trim();
    if (!name || !position || (this.needsHours() && !this.hoursGiven()) || (this.photoRequired() && !this.photo())) return;
    const hours = this.needsHours() ? { openingTime: this.opening(), closingTime: this.closing() } : {};
    this.saved.emit({
      place: {
        ...hours, name, category: this.category(), description: this.description, neighborhood: this.neighborhood() || undefined, sector: this.sector().trim() || undefined,
        localNames: this.localNames.split(',').map((other) => other.trim()).filter(Boolean),
        lat: position.lat, lon: position.lon, accuracyM: position.accuracy,
      },
      photo: this.photo(),
    });
  }

  /** En cas d'échec, l'envoi reste possible : le serveur retrouve lui-même le quartier et la ville. */
  private async locate(position: LivePosition): Promise<void> {
    this.neighborhood.set('');
    const area = await this.api.get<Area>('/places/area', { lat: position.lat, lon: position.lon }).catch(() => null);
    if (this.position() !== position) return;
    this.area.set(area);
    this.failed.set(!area);
    const previous = this.initial()?.neighborhood;
    this.neighborhood.set(previous && area?.nearby.includes(previous) ? previous : (area?.neighborhood ?? ''));
  }
}
