import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from '../core/api';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { Page, TouristPlace } from '../core/models';
import { ToastService } from '../core/toast.service';
import { PlannerStore } from '../routing/planner.store';
import { Icon } from '../shared/icon';
import { Pager } from '../shared/pager';
import { SecureImage } from '../shared/secure-image';

@Component({
  selector: 'app-tourism',
  imports: [Icon, Pager, SecureImage, TranslatePipe],
  template: `
    <div class="page">
      <div class="page-head"><div><h1>{{ 'nav.tourism' | t }}</h1><p>{{ 'tourism.text' | t }}</p></div></div>
      @if (page(); as p) {
        <div class="grid cols-2">
          @for (item of p.items; track item.id) {
            <article class="card">@if (item.hasPhoto) { <img [secureSrc]="'/tourist-places/' + item.id + '/photo'" [alt]="item.name"> }
              <div><h2>{{ item.name }}</h2>@if (item.city) { <p class="muted hrow"><app-icon name="pin" [size]="16" />{{ item.city }}</p> }<p class="mt">{{ item.description }}</p><button type="button" class="btn small mt" (click)="go(item)"><app-icon name="send" [size]="17" />{{ 'common.goThere' | t }}</button></div></article>
          }
        </div>
        @if (!p.total) { <div class="empty"><app-icon name="camera" [size]="36" /><h2>{{ 'tourism.emptyTitle' | t }}</h2><p>{{ 'tourism.empty' | t }}</p></div> }
        <app-pager [page]="p" (go)="load($event)" />
      }
    </div>`,
  styles: `article { display: grid; gap: 16px; align-content: start; } img { width: 100%; height: 220px; object-fit: cover; border-radius: 10px; }`,
})
export class TourismPage {
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly planner = inject(PlannerStore);
  private readonly router = inject(Router);
  protected readonly page = signal<Page<TouristPlace> | null>(null);

  constructor() {
    void this.load(0);
  }

  async load(page: number): Promise<void> {
    try {
      this.page.set(await this.api.get<Page<TouristPlace>>('/tourist-places', { page }));
    } catch (error) {
      this.toasts.error(error);
    }
  }

  go({ name, city, lat, lon }: TouristPlace): void {
    this.planner.goTo({ source: 'WAKACM', type: 'TOURISM', name, detail: city, lat, lon });
    void this.router.navigateByUrl('/planificateur');
  }
}
