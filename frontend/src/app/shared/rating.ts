import { Component, input, model } from '@angular/core';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { Icon } from './icon';

@Component({
  selector: 'app-rating',
  imports: [Icon, TranslatePipe],
  template: `
    @if (readonly()) {
      <span class="stars" role="img" [attr.aria-label]="'rating.value' | t: { n: value() }">
        @for (n of scale; track n) { <app-icon [name]="n <= value() ? 'star-fill' : 'star'" [size]="16" [class.on]="n <= value()" /> }
      </span>
    } @else {
      <div class="stars" role="radiogroup" [attr.aria-label]="'rating.label' | t">
        @for (n of scale; track n) {
          <button type="button" role="radio" [attr.aria-checked]="n === value()" [attr.aria-label]="'rating.value' | t: { n }" (click)="value.set(n)">
            <app-icon [name]="n <= value() ? 'star-fill' : 'star'" [size]="26" [class.on]="n <= value()" />
          </button>
        }
      </div>
    }`,
  styles: `
    .stars { display: inline-flex; gap: 2px; }
    button { border: 0; background: none; padding: 6px; cursor: pointer; border-radius: 8px; }
    app-icon { color: var(--input-border); }
    app-icon.on { color: var(--warn); }
    app-icon { transition: color .15s, transform .15s; } button:hover app-icon { transform: scale(1.15); }`,
})
export class Rating {
  readonly value = model(0);
  readonly readonly = input(false);
  readonly scale = [1, 2, 3, 4, 5];
}
