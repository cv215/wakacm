import { Component, model, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '../core/i18n/i18n.service';

/**
 * Heures d'ouverture et de fermeture d'un lieu (heure du Cameroun), ou « Ouvert 24 h/24 » qui les met toutes deux à
 * 00:00. Une fermeture avant l'ouverture veut dire que le lieu ferme après minuit.
 */
@Component({
  selector: 'app-hours-field',
  imports: [FormsModule, TranslatePipe],
  template: `
    <fieldset class="hours" [class.invalid]="invalid()">
      <legend>{{ 'hours.title' | t }}</legend>
      <label class="check"><input type="checkbox" [ngModel]="allDay()" (ngModelChange)="setAllDay($event)" [ngModelOptions]="{ standalone: true }">{{ 'hours.allDayCheck' | t }}</label>
      @if (!allDay()) {
        <div class="pair">
          <label class="field"><span>{{ 'hours.opening' | t }}</span><input type="time" [ngModel]="opening()" (ngModelChange)="opening.set($event)" [ngModelOptions]="{ standalone: true }" required [attr.aria-invalid]="invalid() && !opening()"></label>
          <label class="field"><span>{{ 'hours.closing' | t }}</span><input type="time" [ngModel]="closing()" (ngModelChange)="closing.set($event)" [ngModelOptions]="{ standalone: true }" required [attr.aria-invalid]="invalid() && !closing()"></label>
        </div>
        <small class="muted">{{ 'hours.hint' | t }}</small>
      }
      @if (invalid()) { <p class="error-text small-text" role="alert">{{ 'hours.missing' | t }}</p> }
    </fieldset>`,
  styles: `
    .hours { margin: 0 0 14px; padding: 12px 14px 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--input); min-width: 0; }
    .hours.invalid { border-color: var(--danger); }
    legend { padding: 0 6px; font-weight: 700; }
    .check { display: flex; align-items: center; gap: 10px; min-height: 40px; font-weight: 600; cursor: pointer; }
    .check input { width: 20px; height: 20px; accent-color: var(--primary-ink); }
    .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 0 12px; margin-top: 6px; }
    .pair .field { margin-bottom: 8px; }
    [aria-invalid='true'] { border-color: var(--danger) !important; }
    .error-text { color: var(--danger); margin: 8px 0 0; }`,
})
export class HoursField {
  readonly opening = model('');
  readonly closing = model('');
  readonly invalid = input(false);
  protected allDay = (): boolean => !!this.opening() && this.opening() === this.closing();

  protected setAllDay(on: boolean): void {
    this.opening.set(on ? '00:00' : '');
    this.closing.set(on ? '00:00' : '');
  }
}
