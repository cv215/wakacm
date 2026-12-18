import { Component, computed, input, signal } from '@angular/core';
import { Count } from '../core/models';

/** Barres verticales pour une série quotidienne, avec valeur au survol ou au clavier et tableau équivalent. */
@Component({
  selector: 'app-bar-chart',
  template: `
    <p class="readout num" aria-hidden="true">@if (hover(); as item) { <strong>{{ item.total }}</strong> · {{ format()(item.name) }} } @else { &nbsp; }</p>
    <div class="plot" role="img" [attr.aria-label]="label()" (pointerleave)="hover.set(null)">
      <span class="max num">{{ max() }}</span>
      @for (item of data(); track item.name) {
        <div class="slot" (pointerenter)="hover.set(item)"><i [style.height.%]="(item.total / max()) * 100" [class.on]="hover() === item"></i></div>
      }
    </div>
    <p class="axis muted num"><span>{{ format()(data()[0].name) }}</span><span>{{ format()(data()[data().length - 1].name) }}</span></p>
    <table class="sr-only"><caption>{{ label() }}</caption>@for (item of data(); track item.name) { <tr><th>{{ item.name }}</th><td>{{ item.total }}</td></tr> }</table>`,
  styles: `
    .readout { min-height: 24px; font-size: 14px; color: var(--muted); } .readout strong { color: var(--text); }
    .plot { position: relative; display: flex; align-items: flex-end; height: 190px; border-bottom: 1px solid var(--input-border); border-top: 1px dashed var(--border); }
    .max { position: absolute; right: 0; top: -22px; font-size: 12px; color: var(--muted); }
    .slot { flex: 1; height: 100%; display: flex; align-items: flex-end; justify-content: center; min-width: 0; }
    i { width: min(70%, 26px); min-width: 2px; background: var(--primary-ink); border-radius: 4px 4px 0 0; } i.on { opacity: .7; }
    .axis { display: flex; justify-content: space-between; font-size: 12.5px; margin-top: 6px; }`,
})
export class BarChart {
  readonly data = input.required<Count[]>();
  readonly label = input.required<string>();
  readonly format = input<(name: string) => string>((name) => name);
  protected readonly hover = signal<Count | null>(null);
  protected readonly max = computed(() => Math.max(1, ...this.data().map((item) => item.total)));
}
