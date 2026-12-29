import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../core/api';
import { CodePipe, I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { BusinessDetail } from '../core/models';
import { ToastService } from '../core/toast.service';
import { PlannerStore } from '../routing/planner.store';
import { Icon } from '../shared/icon';
import { Rating } from '../shared/rating';
import { SecureImage } from '../shared/secure-image';

@Component({
  selector: 'app-business',
  imports: [CodePipe, FormsModule, Icon, Rating, SecureImage, TranslatePipe],
  template: `
    @if (detail(); as d) {
      <div class="page narrow">
        <div class="page-head"><div><span class="badge info">{{ d.business.category | code: 'category' }}</span><h1>{{ d.business.name }}</h1>@if (d.business.rating) { <p class="hrow"><app-rating [value]="round(d.business.rating)" [readonly]="true" />{{ d.business.rating }} ({{ d.business.reviewCount }})</p> }</div>
          <button type="button" class="btn" (click)="go()"><app-icon name="send" [size]="18" />{{ 'common.goThere' | t }}</button></div>
        @if (d.business.photoIds.length) { <div class="photos big">@for (id of d.business.photoIds; track id) { <img [secureSrc]="'/businesses/' + d.business.id + '/photos/' + id" [alt]="d.business.name"> }</div> }
        <div class="grid cols-2 start">
          <section class="card"><h2>{{ 'businesses.info' | t }}</h2>
            @if (d.business.description) { <p class="mt">{{ d.business.description }}</p> }
            <dl>
              @if (d.business.address || d.business.city) { <dt>{{ 'businesses.address' | t }}</dt><dd>{{ d.business.address }}{{ d.business.address && d.business.city ? ', ' : '' }}{{ d.business.city }}</dd> }
              @if (d.business.phone) { <dt>{{ 'auth.phone' | t }}</dt><dd><a [href]="'tel:' + d.business.phone">{{ d.business.phone }}</a></dd> }
              @if (d.business.openingHours) { <dt>{{ 'businesses.hours' | t }}</dt><dd>{{ d.business.openingHours }}</dd> }
              @if (d.business.services) { <dt>{{ 'businesses.services' | t }}</dt><dd>{{ d.business.services }}</dd> }
              <dt>GPS</dt><dd class="num">{{ d.business.lat.toFixed(5) }}, {{ d.business.lon.toFixed(5) }}</dd>
            </dl></section>
          <section class="card"><h2>{{ 'businesses.reviews' | t }}</h2>
            <form class="mt" (ngSubmit)="review()"><app-rating [(value)]="rating" /><label class="field mt"><span>{{ 'common.comment' | t }}</span><textarea name="comment" [(ngModel)]="comment" maxlength="1000"></textarea></label><button class="btn small" [disabled]="!rating()">{{ 'businesses.publish' | t }}</button></form>
            @for (item of d.reviews; track $index) { <div class="review"><div class="hrow between"><strong>{{ item.author }}@if (item.mine) { <span class="muted"> ({{ 'common.you' | t }})</span> }</strong><app-rating [value]="item.rating" [readonly]="true" /></div>@if (item.comment) { <p>{{ item.comment }}</p> }<p class="muted small-text">{{ i18n.dateTime(item.createdAt) }}</p></div> }</section>
        </div>
      </div>
    }`,
  styles: `.start { align-items: start; } h1 { margin-top: 10px; } dl { margin-top: 14px; } dt { color: var(--muted); font-size: 13px; margin-top: 10px; } .review { border-top: 1px solid var(--border); padding: 14px 0 0; margin-top: 16px; } .big { margin-bottom: 18px; } .big img { width: 200px; height: 150px; }`,
})
export class BusinessPage implements OnInit {
  readonly id = input.required<string>();
  protected readonly i18n = inject(I18n);
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly planner = inject(PlannerStore);
  private readonly router = inject(Router);
  protected readonly detail = signal<BusinessDetail | null>(null);
  protected readonly rating = signal(0);
  protected comment = '';
  protected readonly round = Math.round;

  ngOnInit(): void {
    void this.run(async () => {
      this.detail.set(await this.api.get<BusinessDetail>(`/businesses/${this.id()}`));
      const mine = this.detail()!.reviews.find((review) => review.mine);
      this.rating.set(mine?.rating ?? 0);
      this.comment = mine?.comment ?? '';
    });
  }

  review(): Promise<void> {
    return this.run(async () => {
      this.detail.set(await this.api.put<BusinessDetail>(`/businesses/${this.id()}/review`, { rating: this.rating(), comment: this.comment || null }));
      this.toasts.success(this.i18n.t('businesses.published'));
    });
  }

  go(): void {
    const { name, city, lat, lon } = this.detail()!.business;
    this.planner.goTo({ source: 'WAKACM', type: 'OTHER', name, detail: city, lat, lon });
    void this.router.navigateByUrl('/planificateur');
  }

  private async run(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (error) {
      this.toasts.error(error);
    }
  }
}
