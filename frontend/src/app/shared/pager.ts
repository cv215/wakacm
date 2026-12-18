import { Component, input, output } from '@angular/core';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { Page } from '../core/models';

@Component({
  selector: 'app-pager',
  imports: [TranslatePipe],
  template: `
    @if (page(); as p) {
      @if (p.totalPages > 1) {
        <nav class="row center" [attr.aria-label]="'common.pagination' | t">
          <button type="button" class="btn ghost small" [disabled]="p.page === 0" (click)="go.emit(p.page - 1)">{{ 'common.previous' | t }}</button>
          <span class="muted">{{ p.page + 1 }} / {{ p.totalPages }}</span>
          <button type="button" class="btn ghost small" [disabled]="p.page + 1 >= p.totalPages" (click)="go.emit(p.page + 1)">{{ 'common.next' | t }}</button>
        </nav>
      }
    }`,
  styles: `nav { margin-top: 18px; gap: 14px; }`,
})
export class Pager {
  readonly page = input<Page<unknown> | null>(null);
  readonly go = output<number>();
}
