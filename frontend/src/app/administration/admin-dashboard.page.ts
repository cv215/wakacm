import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { CodePipe, Key, TranslatePipe } from '../core/i18n/i18n.service';
import { Count, Dashboard } from '../core/models';
import { AdminBase } from './admin-base';
import { BarChart } from './bar-chart';

@Component({
  selector: 'app-admin-dashboard',
  imports: [BarChart, CodePipe, RouterLink, TranslatePipe],
  template: `
    <div class="page-head"><h1>{{ 'admin.dashboard' | t }}</h1>
      <div class="chips" role="group" [attr.aria-label]="'admin.period' | t">@for (days of periods; track days) { <button type="button" class="chip" [attr.aria-pressed]="period() === days" (click)="load(days)">{{ 'profile.days' | t: { n: days } }}</button> }</div></div>
    @if (data(); as d) {
      <dl class="card figures">@for (figure of figures(); track figure.label) { <div><dt>{{ figure.label | t }}</dt><dd class="num">{{ figure.value.toLocaleString(i18n.lang()) }}</dd>@if (figure.note) { <p class="small-text muted">{{ figure.note }}</p> }</div> }</dl>
      @if (d.pendingReports || d.pendingContributions) {
        <div class="row wrap todo">
          @if (d.pendingReports && auth.can('REPORTS_VALIDATE')) { <a class="btn ghost" routerLink="signalements">{{ 'admin.pendingReports' | t: { n: d.pendingReports } }}</a> }
          @if (d.pendingContributions && auth.can('CONTRIBUTIONS_VALIDATE')) { <a class="btn ghost" routerLink="contributions">{{ 'admin.pendingContributions' | t: { n: d.pendingContributions } }}</a> }
        </div>
      }
      <section class="card"><h2>{{ 'admin.tripsPerDay' | t }}</h2><app-bar-chart [data]="d.tripsPerDay" [label]="'admin.tripsPerDay' | t" [format]="day" /></section>
      <div class="grid cols-2">
        <section class="card"><h2>{{ 'admin.modes' | t }}</h2>
          @for (item of d.tripsPerMode; track item.name) { <div class="bar"><span>{{ item.name | code: 'mode' }}</span><strong class="num">{{ item.total }}</strong><i [style.width.%]="share(item, d.tripsPerMode)"></i></div> } @empty { <p class="muted mt">{{ 'admin.noTrips' | t }}</p> }</section>
        <section class="card"><h2>{{ 'admin.cities' | t }}</h2>
          @for (item of d.tripsPerCity; track item.name) { <div class="bar"><span>{{ item.name }}</span><strong class="num">{{ item.total }}</strong><i [style.width.%]="share(item, d.tripsPerCity)"></i></div> } @empty { <p class="muted mt">{{ 'admin.noTrips' | t }}</p> }</section>
      </div>
      <section class="card"><h2>{{ 'admin.activity' | t }}</h2><ul>@for (log of d.recentActivity; track log.id) { <li><strong>{{ log.action | code: 'log' }}</strong> <span class="muted">{{ log.detail }} · {{ log.actor }} · {{ i18n.dateTime(log.createdAt) }}</span></li> } @empty { <li class="muted">{{ 'admin.noActivity' | t }}</li> }</ul></section>
    } @else if (!auth.can('STATS_VIEW')) { <p class="notice">{{ 'admin.noStats' | t }}</p> }`,
  styles: `
    :host { display: grid; gap: 18px; } .page-head { margin-bottom: 0; }
    .figures { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 20px 24px; }
    dt { color: var(--muted); font-size: 14px; } dd { font: 800 28px/1.2 var(--heading); letter-spacing: -.03em; margin-top: 2px; }
    .bar { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; margin-top: 14px; } .bar i { grid-column: 1 / -1; height: 8px; min-width: 4px; border-radius: 4px; background: var(--primary-ink); }
    ul { list-style: none; } li { padding: 10px 0; border-top: 1px solid var(--border); overflow-wrap: anywhere; } li:first-child { border: 0; }`,
})
export class AdminDashboardPage extends AdminBase {
  protected readonly auth = inject(AuthService);
  protected readonly periods = [7, 30, 90];
  protected readonly period = signal(30);
  protected readonly data = signal<Dashboard | null>(null);
  protected readonly figures = computed<{ label: Key; value: number; note?: string }[]>(() => {
    const d = this.data();
    if (!d) return [];
    return [
      { label: 'admin.users', value: d.users, note: this.i18n.t('admin.newUsers', { n: d.newUsers }) },
      { label: 'admin.trips', value: d.trips, note: this.i18n.t('admin.periodTrips', { n: d.periodTrips }) },
      { label: 'admin.activeTrips', value: d.activeTrips }, { label: 'nav.reports', value: d.reports },
      { label: 'nav.contributions', value: d.contributions }, { label: 'nav.businesses', value: d.businesses },
    ];
  });
  protected readonly day = (name: string) => new Date(name).toLocaleDateString(this.i18n.lang(), { day: 'numeric', month: 'short', timeZone: 'UTC' });

  constructor() {
    super();
    if (this.auth.can('STATS_VIEW')) void this.load(30);
  }

  load(days: number): Promise<void> {
    this.period.set(days);
    return this.run(async () => this.data.set(await this.api.get<Dashboard>('/admin/dashboard', { days })));
  }

  share(item: Count, all: Count[]): number {
    return (item.total / Math.max(...all.map((other) => other.total))) * 100;
  }
}
