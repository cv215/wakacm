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

/** Pagination de la maquette : flèches et numéros de page, la page courante en évidence. */
@Component({
  selector: 'app-pager',
  imports: [Icon, TranslatePipe],
  template: `
    @if (page(); as p) {
      @if (p.totalPages > 1) {
        <nav [attr.aria-label]="'common.pagination' | t">
          <button type="button" class="arrow" [disabled]="p.page === 0" (click)="go.emit(p.page - 1)" [attr.aria-label]="'common.previous' | t"><app-icon name="chevron" [size]="18" class="back" /></button>
          @for (n of numbers(); track $index) {
            @if (n === null) { <span class="gap" aria-hidden="true">…</span> }
            @else { <button type="button" class="num" [class.on]="n === p.page" [attr.aria-current]="n === p.page ? 'page' : null" (click)="n !== p.page && go.emit(n)">{{ n + 1 }}</button> }
          }
          <button type="button" class="arrow" [disabled]="p.page + 1 >= p.totalPages" (click)="go.emit(p.page + 1)" [attr.aria-label]="'common.next' | t"><app-icon name="chevron" [size]="18" /></button>
        </nav>
      }
    }`,
  styles: `
    nav { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px; margin-top: 18px; }
    button { display: grid; place-items: center; min-width: 40px; height: 40px; padding: 0 10px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--text); font: inherit; font-weight: 650; cursor: pointer; transition: background .15s, border-color .15s; }
    button:hover:not(:disabled):not(.on) { border-color: var(--soft-border); background: var(--input); }
    button:disabled { opacity: .4; cursor: not-allowed; }
    .num.on { background: var(--pager-on, var(--primary)); border-color: transparent; color: var(--pager-on-text, var(--on-primary)); cursor: default; }
    .arrow { border-color: transparent; background: none; }
    .back { transform: rotate(180deg); }
    .gap { min-width: 20px; text-align: center; color: var(--muted); }`,
})
export class Pager {
  readonly page = input<Page<unknown> | null>(null);
  readonly go = output<number>();
  protected readonly numbers = computed(() => {
    const p = this.page();
    return p ? pageWindow(p.page, p.totalPages) : [];
  });
}
