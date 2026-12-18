import { Component, inject, input, output } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { Favorite } from '../core/models';
import { PlannerStore } from '../routing/planner.store';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-favorite-list',
  imports: [Icon, TranslatePipe],
  template: `
    <ul class="list">
      @for (item of items(); track item.id) {
        <li><span class="tile"><app-icon name="heart" /></span><div class="grow"><strong class="clip">{{ item.label }}</strong>@if (item.detail) { <p class="muted small-text clip">{{ item.detail }}</p> }</div>
          <button type="button" class="btn small" (click)="go(item)">{{ 'common.goThere' | t }}</button>
          @if (removable()) { <button type="button" class="icon-btn" (click)="removed.emit(item)" [attr.aria-label]="('common.delete' | t) + ' ' + item.label"><app-icon name="trash" [size]="18" /></button> }</li>
      }
    </ul>`,
  styles: `strong { display: block; } li { flex-wrap: nowrap !important; }`,
})
export class FavoriteList {
  readonly items = input.required<Favorite[]>();
  readonly removable = input(false);
  readonly removed = output<Favorite>();
  private readonly planner = inject(PlannerStore);
  private readonly router = inject(Router);

  go(item: Favorite): void {
    this.planner.goTo({ source: 'USER', type: 'OTHER', name: item.label, detail: item.detail, lat: item.lat, lon: item.lon });
    void this.router.navigateByUrl('/planificateur');
  }
}
