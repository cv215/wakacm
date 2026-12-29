import { Component, computed, signal } from '@angular/core';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { Page, Place, Report } from '../core/models';
import { MapView } from '../map/map-view';
import { Icon } from '../shared/icon';
import { Pager } from '../shared/pager';
import { SecureImage } from '../shared/secure-image';
import { AdminBase } from './admin-base';
import { Decision, DecisionBar } from './decision-bar';

@Component({
  selector: 'app-admin-reports',
  imports: [CodePipe, DecisionBar, Icon, MapView, Pager, SecureImage, TranslatePipe],
  template: `
    <div class="page-head"><h1>{{ 'nav.reports' | t }}</h1><div class="chips">@for (item of statuses; track item) { <button type="button" class="chip" [attr.aria-pressed]="status() === item" (click)="choose(item)">{{ item | code: 'status' }}</button> }</div></div>
    @if (page(); as p) {
      @if (p.items.length) { <div class="card map"><app-map [places]="places()" /></div> }
      <ul class="list">@for (item of p.items; track item.id) {
        <li><div class="thumb" [class.empty]="!item.photoIds.length">@if (item.photoIds.length) { <img [secureSrc]="'/reports/' + item.id + '/photos/' + item.photoIds[0]" [alt]="'reports.photo' | t"> } @else { <app-icon name="shield-alert" [size]="30" /> }</div>
          <div class="grow"><strong class="title">{{ item.type | code: 'reportType' }}</strong>
          <p class="muted small-text num meta"><app-icon name="clock" [size]="14" />{{ i18n.dateTime(item.createdAt) }}<app-icon name="pin" [size]="14" />{{ item.lat.toFixed(5) }}, {{ item.lon.toFixed(5) }}</p>
          @if (item.description) { <p class="desc">{{ item.description }}</p> }
          @if (item.photoIds.length > 1) { <div class="photos mt">@for (id of item.photoIds.slice(1); track id) { <img [secureSrc]="'/reports/' + item.id + '/photos/' + id" [alt]="'reports.photo' | t"> }</div> }
          @if (item.status === 'PENDING') { <app-decision-bar [busy]="busy()" (decided)="decide(item, $event)" /> }
          @if (active(item)) { <div class="hrow mt"><span class="badge ok">{{ 'admin.activeUntil' | t: { date: i18n.dateTime(item.expiresAt!) } }}</span><button type="button" class="btn ghost small" (click)="close(item)">{{ 'admin.closeAlert' | t }}</button></div> }</div></li>
      } @empty { <li class="muted">{{ 'admin.nothingHere' | t }}</li> }</ul><app-pager [page]="p" (go)="load($event)" />
    }`,
  styles: `
    .map { padding: 0; overflow: hidden; margin-bottom: 14px; border-radius: 16px; } app-map { height: 300px; }
    .list > li { align-items: flex-start; gap: 16px; border-radius: 16px; padding: 16px !important; transition: border-color .15s, box-shadow .15s; }
    .list > li:hover { border-color: var(--soft-border); box-shadow: var(--shadow); }
    .thumb { display: grid; place-items: center; width: 132px; height: 96px; flex: none; overflow: hidden; border-radius: 12px; background: var(--danger-soft); color: var(--danger); }
    .thumb img { width: 100%; height: 100%; object-fit: cover; }
    .title { font-size: 16px; }
    .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; margin-top: 2px; } .meta app-icon:not(:first-child) { margin-left: 8px; }
    .desc { margin-top: 6px; }
    .photos { display: flex; gap: 8px; flex-wrap: wrap; }
    .photos img { width: 92px; height: 68px; object-fit: cover; border-radius: 10px; }
    @media (max-width: 640px) { .thumb { width: 100%; height: 160px; } .thumb.empty { width: 52px; height: 52px; border-radius: 14px; } .thumb.empty app-icon { transform: scale(.8); } }`,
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
