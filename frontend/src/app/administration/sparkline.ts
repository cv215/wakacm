import { Component, computed, input } from '@angular/core';
import { Count } from '../core/models';

/** Mini-courbe d'une série par jour (sans axe) : aire légère et trait, à la couleur du texte courant. */
@Component({
  selector: 'app-sparkline',
  template: `
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
      <path class="area" [attr.d]="area()" /><path class="line" [attr.d]="line()" vector-effect="non-scaling-stroke" />
    </svg>`,
  styles: `
    :host { display: block; height: 38px; color: inherit; } svg { width: 100%; height: 100%; display: block; overflow: visible; }
    .area { fill: currentColor; opacity: .12; } .line { fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }`,
})
export class Sparkline {
  readonly data = input<Count[]>([]);
  private readonly points = computed(() => {
    const values = this.data().map((item) => item.total);
    if (values.length < 2) return [];
    const max = Math.max(1, ...values);
    return values.map((value, i) => [(i / (values.length - 1)) * 100, 30 - (value / max) * 27] as const);
  });
  protected readonly line = computed(() => this.points().map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' '));
  protected readonly area = computed(() => (this.points().length ? `${this.line()} L100 32 L0 32 Z` : ''));
}
