import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Api } from '../core/api';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { Landmark, LatLon } from '../core/models';
import { PlaceCategories } from '../core/place-categories';
import { LocationPicker } from '../map/location-picker';
import { HoursField } from '../shared/hours-field';
import { PhotoField } from '../shared/photo-field';

export interface LandmarkInput { name: string; localNames: string[]; category: string; city: string; neighborhood: string; sector: string; description: string; lat: number; lon: number; openingTime: string | null; closingTime: string | null }
export interface LandmarkSubmission { place: LandmarkInput; photo: File | null }

const FILLED = Validators.pattern(/\S/);

@Component({
  selector: 'app-landmark-form',
  imports: [CodePipe, HoursField, LocationPicker, PhotoField, ReactiveFormsModule, TranslatePipe],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()">
      <label class="field"><span>{{ 'landmark.name' | t }}</span><input type="text" formControlName="name" maxlength="150" required [attr.aria-invalid]="invalid('name')"></label>
      <label class="field"><span>{{ 'landmark.localNames' | t }}</span><input type="text" formControlName="localNames"><small>{{ 'landmark.localNamesHint' | t }}</small></label>
      <label class="field"><span>{{ 'common.category' | t }}</span><select formControlName="category" (change)="category.set(form.controls.category.value)">@for (c of categories(); track c) { <option [value]="c">{{ c | code: 'category' }}</option> }</select></label>
      @if (category() !== 'HOME') { <app-hours-field [(opening)]="opening" [(closing)]="closing" [invalid]="tried() && !hoursOk()" /> }
      <app-location-picker [(point)]="point" />
      <div class="grid cols-2 pair">
        <label class="field"><span>{{ 'common.city' | t }}</span><input type="text" formControlName="city" maxlength="100" required [attr.aria-invalid]="invalid('city')"></label>
        <label class="field"><span>{{ 'landmark.neighborhood' | t }}</span><input type="text" formControlName="neighborhood" maxlength="100" required [attr.aria-invalid]="invalid('neighborhood')"></label>
      </div>
      <label class="field"><span>{{ 'address.sector' | t }}</span><input type="text" formControlName="sector" maxlength="100"></label>
      <app-photo-field [(photo)]="photo" [current]="value()?.photoPath" />
      <label class="field"><span>{{ 'common.description' | t }}</span><textarea formControlName="description" maxlength="1000"></textarea></label>
      @if (tried() && (form.invalid || !point() || !hoursOk())) { <p class="error-text small-text" role="alert">{{ 'landmark.incomplete' | t }}</p> }
      <button class="btn block" [disabled]="busy()">{{ submitLabel() }}</button>
    </form>`,
  styles: `.pair { gap: 0 14px; } [aria-invalid='true'] { border-color: var(--danger); } .error-text { color: var(--danger); margin-bottom: 10px; }`,
})
export class LandmarkForm {
  readonly value = input<Landmark | null>(null);
  readonly submitLabel = input.required<string>();
  readonly busy = input(false);
  readonly saved = output<LandmarkSubmission>();
  private readonly kinds = inject(PlaceCategories);
  protected readonly categories = computed(() => {
    const codes = this.kinds.codes();
    const current = this.value()?.category;
    return current && !codes.includes(current) ? [...codes, current] : codes;
  });
  protected readonly point = signal<LatLon | null>(null);
  protected readonly photo = signal<File | null>(null);
  protected readonly tried = signal(false);
  protected readonly category = signal('OTHER');
  protected readonly opening = signal('');
  protected readonly closing = signal('');
  private readonly api = inject(Api);
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, FILLED]], localNames: '', category: 'OTHER',
    city: ['', [Validators.required, FILLED]], neighborhood: ['', [Validators.required, FILLED]], sector: '', description: '',
  });

  constructor() {
    void this.kinds.load();
    effect(() => {
      const value = this.value();
      this.tried.set(false);
      this.form.reset(value ? { name: value.name, localNames: value.localNames.join(', '), category: value.category, city: value.city ?? '', neighborhood: value.neighborhood ?? '', sector: value.sector ?? '', description: value.description ?? '' } : undefined);
      this.point.set(value ? { lat: value.lat, lon: value.lon } : null);
      this.photo.set(null);
      this.category.set(value?.category ?? 'OTHER');
      this.opening.set(value?.openingTime ?? '');
      this.closing.set(value?.closingTime ?? '');
    });
    effect(() => {
      const point = this.point();
      if (point) void this.suggestArea(point);
    });
  }

  /**
   * Un domicile n'a pas d'horaires ; un nouveau lieu doit avoir les deux heures. Un lieu ancien enregistré sans
   * horaires peut être modifié sans en inventer, mais une heure seule n'est jamais acceptée.
   */
  protected hoursOk(): boolean {
    if (this.category() === 'HOME') return true;
    const given = [this.opening(), this.closing()].filter(Boolean).length;
    return given === 2 || (given === 0 && !!this.value());
  }

  protected invalid(field: 'name' | 'city' | 'neighborhood'): boolean {
    return this.tried() && this.form.controls[field].invalid;
  }

  submit(): void {
    this.tried.set(true);
    const point = this.point();
    if (this.form.invalid || !point || !this.hoursOk()) return;
    const values = this.form.getRawValue();
    const localNames = values.localNames.split(',').map((name) => name.trim()).filter(Boolean);
    const home = values.category === 'HOME';
    const hours = { openingTime: home ? null : this.opening() || null, closingTime: home ? null : this.closing() || null };
    this.saved.emit({ place: { ...values, ...hours, localNames, lat: point.lat, lon: point.lon }, photo: this.photo() });
  }

  /** Propose la ville et le quartier du point choisi, sans jamais remplacer ce qui a été saisi. */
  private async suggestArea(point: LatLon): Promise<void> {
    const area = await this.api.get<{ city?: string; neighborhood?: string }>('/places/area', { lat: point.lat, lon: point.lon }).catch(() => null);
    if (!area || this.point() !== point) return;
    for (const field of ['city', 'neighborhood'] as const) {
      const control = this.form.controls[field];
      if (control.pristine && (!this.value() || !control.value)) control.setValue(area[field] ?? '');
    }
  }
}
