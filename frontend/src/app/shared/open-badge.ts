import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { OpeningHours, openState } from '../core/opening-hours';

/**
 * « Ouvert · ferme à 20:00 » en vert ou « Fermé · ouvre à 08:00 » en rouge, recalculé chaque minute à l'heure du
 * Cameroun. Rien n'est affiché pour un lieu sans horaires (domicile, lieu enregistré avant les horaires).
 */
@Component({
  selector: 'app-open-badge',
  imports: [TranslatePipe],
  template: `
    @if (state(); as s) {
      <span class="badge" [class.ok]="s.open" [class.bad]="!s.open"><i aria-hidden="true"></i>{{ s.allDay ? ('hours.allDay' | t) : s.open ? ('hours.openUntil' | t: { time: s.next }) : ('hours.closedUntil' | t: { time: s.next }) }}</span>
      @if (full() && !s.allDay) { <span class="range num">{{ 'hours.range' | t: { from: hours().openingTime!, to: hours().closingTime! } }}</span> }
    }`,
  styles: `
    :host { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; }
    :host:empty { display: none; }
    .badge { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
    .badge i { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
    .range { font-size: 13px; color: var(--muted); }`,
})
export class OpenBadge {
  readonly hours = input.required<OpeningHours>();
  /** Ajoute la plage « 08:00 – 20:00 » à côté de l'état. */
  readonly full = input(false);
  private readonly now = signal(new Date());
  protected readonly state = computed(() => openState(this.hours(), this.now()));

  constructor() {
    const timer = setInterval(() => this.now.set(new Date()), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
