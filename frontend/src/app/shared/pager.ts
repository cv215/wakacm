import { Component, computed, input, output } from '@angular/core';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { Page } from '../core/models';
import { Icon } from './icon';

/** Numéros affichés : la première page, la dernière, et deux de chaque côté de la page courante ; « null » marque un saut. */
export function pageWindow(current: number, total: number): (number | null)[] {
  const shown = new Set([0, total - 1]);
  for (let i = current - 2; i <= current + 2; i++) if (i >= 0 && i < total) shown.add(i);
  // Un « … » à la place d'une seule page ne fait rien gagner : on montre la page.
  for (const n of [...shown]) if (shown.has(n + 2) && !shown.has(n + 1)) shown.add(n + 1);
  const sorted = [...shown].sort((a, b) => a - b);
  return sorted.flatMap((n, i) => (i > 0 && n - sorted[i - 1] > 1 ? [null, n] : [n]));
}

/** Pagination Bootstrap : flèches et numéros de page, la page courante en évidence. */
@Component({
  selector: 'app-pager',
  imports: [Icon, TranslatePipe],
  template: `
    @if (page(); as p) {
      @if (p.totalPages > 1) {
        <nav [attr.aria-label]="'common.pagination' | t">
          <ul class="pagination mb-0">
            <li class="page-item" [class.disabled]="p.page === 0"><button type="button" class="page-link" [disabled]="p.page === 0" (click)="go.emit(p.page - 1)" [attr.aria-label]="'common.previous' | t"><app-icon name="chevron" [size]="16" class="back" /></button></li>
            @for (n of numbers(); track $index) {
              @if (n === null) { <li class="page-item disabled" aria-hidden="true"><span class="page-link">…</span></li> }
              @else { <li class="page-item" [class.active]="n === p.page"><button type="button" class="page-link num" [attr.aria-current]="n === p.page ? 'page' : null" (click)="n !== p.page && go.emit(n)">{{ n + 1 }}</button></li> }
            }
            <li class="page-item" [class.disabled]="p.page + 1 >= p.totalPages"><button type="button" class="page-link" [disabled]="p.page + 1 >= p.totalPages" (click)="go.emit(p.page + 1)" [attr.aria-label]="'common.next' | t"><app-icon name="chevron" [size]="16" /></button></li>
          </ul>
        </nav>
      }
    }`,
  styles: `
    nav { display: flex; justify-content: center; margin-top: 18px; }
    .pagination { --bs-pagination-color: var(--text); --bs-pagination-bg: var(--card); --bs-pagination-border-color: var(--border);
      --bs-pagination-hover-color: var(--primary); --bs-pagination-hover-bg: var(--primary-soft); --bs-pagination-hover-border-color: var(--border);
      --bs-pagination-focus-color: var(--primary); --bs-pagination-focus-bg: var(--primary-soft); --bs-pagination-focus-box-shadow: 0 0 0 .25rem rgb(0 122 94 / .25);
      --bs-pagination-active-bg: var(--pager-on, var(--primary)); --bs-pagination-active-border-color: var(--pager-on, var(--primary)); --bs-pagination-active-color: var(--pager-on-text, #fff);
      --bs-pagination-disabled-bg: var(--card); --bs-pagination-disabled-color: var(--muted); --bs-pagination-disabled-border-color: var(--border);
      flex-wrap: wrap; box-shadow: var(--bs-box-shadow-sm); border-radius: var(--bs-border-radius); }
    .page-link { display: grid; place-items: center; min-width: 40px; height: 40px; font: inherit; font-weight: 600; cursor: pointer; }
    .page-item.active .page-link { cursor: default; }
    .back { transform: rotate(180deg); }`,
})
export class Pager {
  readonly page = input<Page<unknown> | null>(null);
  readonly go = output<number>();
  protected readonly numbers = computed(() => {
    const p = this.page();
    return p ? pageWindow(p.page, p.totalPages) : [];
  });
}
