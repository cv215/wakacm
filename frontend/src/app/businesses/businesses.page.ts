import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { FeatureService } from '../core/feature.service';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { BUSINESS_CATEGORIES, Business, Page } from '../core/models';
import { ToastService } from '../core/toast.service';
import { Icon } from '../shared/icon';
import { Pager } from '../shared/pager';
import { Rating } from '../shared/rating';
import { SecureImage } from '../shared/secure-image';

@Component({
  selector: 'app-businesses',
  imports: [CodePipe, Icon, Pager, Rating, RouterLink, SecureImage, TranslatePipe],
  template: `
    <div class="page">
      <div class="page-head"><div><h1>{{ 'nav.businesses' | t }}</h1><p>{{ 'businesses.text' | t }}</p></div></div>
      <div class="chips scroll"><button type="button" class="chip" [attr.aria-pressed]="!category()" (click)="choose('')">{{ 'common.all' | t }}</button>
        @for (item of categories; track item) { <button type="button" class="chip" [attr.aria-pressed]="category() === item" (click)="choose(item)">{{ item | code: 'category' }}</button> }</div>
      @if (page(); as p) {
        <div class="grid cols-3 mt">
          @for (item of p.items; track item.id) {
            <a class="card item" [routerLink]="['/etablissements', item.id]">
              @if (item.photoIds.length) { <img [secureSrc]="'/businesses/' + item.id + '/photos/' + item.photoIds[0]" alt=""> }
              <span class="muted small-text">{{ item.category | code: 'category' }}{{ item.city ? ' · ' + item.city : '' }}</span><h2>{{ item.name }}</h2>
              @if (item.rating) { <span class="hrow"><app-rating [value]="round(item.rating)" [readonly]="true" /><span class="muted num">{{ item.rating }} ({{ item.reviewCount }})</span></span> } @else { <span class="muted small-text">{{ 'businesses.noReview' | t }}</span> }
            </a>
          }
        </div>
        @if (!p.total) { <div class="empty"><app-icon name="building" [size]="36" /><h2>{{ 'businesses.emptyTitle' | t }}</h2><p>{{ 'businesses.empty' | t }}</p>@if (features.enabled('NEARBY')) { <a class="btn" routerLink="/a-proximite">{{ 'nav.nearby' | t }}</a> }</div> }
        <app-pager [page]="p" (go)="load($event)" />
      }
    </div>`,
  styles: `.item { text-decoration: none; color: var(--text); display: grid; gap: 6px; align-content: start; } .item:hover { border-color: var(--soft-border); } .item img { width: 100%; height: 150px; object-fit: cover; border-radius: 10px; margin-bottom: 6px; }`,
})
export class BusinessesPage {
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  protected readonly features = inject(FeatureService);
  protected readonly categories = BUSINESS_CATEGORIES;
  protected readonly category = signal('');
  protected readonly page = signal<Page<Business> | null>(null);
  protected readonly round = Math.round;

  constructor() {
    void this.load(0);
  }

  choose(category: string): void {
    this.category.set(category);
    void this.load(0);
  }

  async load(page: number): Promise<void> {
    try {
      this.page.set(await this.api.get<Page<Business>>('/businesses', { page, size: 18, category: this.category() }));
    } catch (error) {
      this.toasts.error(error);
    }
  }
}
