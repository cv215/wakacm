import { Component, computed, signal } from '@angular/core';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { Page, Place, Report } from '../core/models';
import { MapView } from '../map/map-view';
import { Pager } from '../shared/pager';
import { SecureImage } from '../shared/secure-image';
import { AdminBase } from './admin-base';
import { Decision, DecisionBar } from './decision-bar';

@Component({
  selector: 'app-admin-reports',
  imports: [CodePipe, DecisionBar, MapView, Pager, SecureImage, TranslatePipe],
  template: `
    <div class="page-head"><h1>{{ 'nav.reports' | t }}</h1><div class="chips">@for (item of statuses; track item) { <button type="button" class="chip" [attr.aria-pressed]="status() === item" (click)="choose(item)">{{ item | code: 'status' }}</button> }</div></div>
    @if (page(); as p) {
      @if (p.items.length) { <div class="card map"><app-map [places]="places()" /></div> }
      <ul class="list">@for (item of p.items; track item.id) {
        <li><div class="grow"><div class="row between wrap"><strong>{{ item.type | code: 'reportType' }}</strong><span class="muted small-text num">{{ i18n.dateTime(item.createdAt) }} · {{ item.lat.toFixed(5) }}, {{ item.lon.toFixed(5) }}</span></div>
          @if (item.description) { <p>{{ item.description }}</p> }
          @if (item.photoIds.length) { <div class="photos mt">@for (id of item.photoIds; track id) { <img [secureSrc]="'/reports/' + item.id + '/photos/' + id" [alt]="'reports.photo' | t"> }</div> }
          @if (item.status === 'PENDING') { <app-decision-bar [busy]="busy()" (decided)="decide(item, $event)" /> }
          @if (active(item)) { <div class="row mt"><span class="badge ok">{{ 'admin.activeUntil' | t: { date: i18n.dateTime(item.expiresAt!) } }}</span><button type="button" class="btn ghost small" (click)="close(item)">{{ 'admin.closeAlert' | t }}</button></div> }</div></li>
      } @empty { <li class="muted">{{ 'admin.nothingHere' | t }}</li> }</ul><app-pager [page]="p" (go)="load($event)" />
    }`,
  styles: `
    .map { padding: 0; overflow: hidden; margin-bottom: 14px; border-radius: 16px; } app-map { height: 300px; }
    .list > li { border-radius: 14px; padding: 16px !important; }
    .photos { display: flex; gap: 8px; flex-wrap: wrap; }
    .photos img { width: 132px; height: 96px; object-fit: cover; border-radius: 10px; }`,
})
export class AdminReportsPage extends AdminBase {
  protected readonly statuses: Report['status'][] = ['PENDING', 'VALIDATED', 'REJECTED'];
  protected readonly status = signal<Report['status']>('PENDING');
  protected readonly page = signal<Page<Report> | null>(null);
  protected readonly places = computed<Place[]>(() => (this.page()?.items ?? []).map((r) => ({ source: 'USER', type: 'OTHER', name: this.i18n.code('reportType', r.type), lat: r.lat, lon: r.lon })));

  constructor() {
    super();
    void this.load(0);
  }

  choose(status: Report['status']): void {
    this.status.set(status);
    void this.load(0);
  }

  load(page: number): Promise<void> {
    return this.run(async () => this.page.set(await this.api.get<Page<Report>>('/admin/reports', { status: this.status(), page })));
  }

  decide(item: Report, decision: Decision): Promise<void> {
    return this.run(async () => {
      await this.api.put(`/admin/reports/${item.id}`, decision);
      await this.load(this.page()!.page);
    }, this.i18n.t('common.saved'));
  }

  active(item: Report): boolean {
    return item.status === 'VALIDATED' && !!item.expiresAt && new Date(item.expiresAt) > new Date();
  }

  close(item: Report): Promise<void> {
    return this.run(async () => {
      await this.api.post(`/admin/reports/${item.id}/close`);
      await this.load(this.page()!.page);
    }, this.i18n.t('common.saved'));
  }
}
