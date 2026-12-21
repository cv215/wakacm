import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { CodePipe, Key, TranslatePipe } from '../core/i18n/i18n.service';
import { Count, Dashboard } from '../core/models';
import { Icon, IconName } from '../shared/icon';
import { AdminBase } from './admin-base';
import { BarChart } from './bar-chart';

interface Figure { label: Key; value: number; icon: IconName; tone: 'green' | 'teal' | 'red' | 'yellow'; note: string; link?: string; tab?: string }
interface Slice { name: string; total: number; share: number; color: string; dash: string; offset: number }

/** Couleurs de l'anneau « Répartition des trajets », dans l'ordre des moyens de transport. */
const MODE_COLORS: Record<string, string> = { CAR: '#1F78D1', MOTORCYCLE: '#F2B705', WALK: '#1E8E3E', BICYCLE: '#0E7C86' };
const SPARE = ['#6B7F73', '#8E5BB8', '#2F6FD1'];
/** Circonférence du cercle de l'anneau (rayon 15.9155 : 100 unités pour un tour). */
const RING = 100;

/**
 * Tableau de bord de la maquette : quatre chiffres clés en cartes (utilisateurs, trajets, signalements,
 * contributions, avec ce qui attend une décision), villes les plus actives, répartition des trajets en anneau,
 * trajets par jour et activité récente. Toutes les valeurs viennent du serveur pour la période choisie.
 */
@Component({
  selector: 'app-admin-dashboard',
  imports: [BarChart, CodePipe, FormsModule, Icon, RouterLink, TranslatePipe],
  template: `
    <div class="page-head"><h1>{{ 'admin.dashboardTitle' | t }}</h1>
      @if (auth.can('STATS_VIEW')) {
        <label class="period"><span class="sr-only">{{ 'admin.period' | t }}</span>
          <select [ngModel]="period()" (ngModelChange)="load($event)">@for (days of periods; track days) { <option [ngValue]="days">{{ 'admin.lastDays' | t: { n: days } }}</option> }</select></label>
      }
    </div>
    @if (data(); as d) {
      <div class="figures">
        @for (figure of figures(); track figure.label) {
          <article class="card figure">
            <div class="top"><span class="tile" [class]="figure.tone"><app-icon [name]="figure.icon" [size]="20" /></span><span class="label">{{ figure.label | t }}</span></div>
            <p class="value num">{{ figure.value.toLocaleString(i18n.lang()) }}</p>
            @if (figure.link) { <a class="note" [routerLink]="figure.link" [queryParams]="{ onglet: figure.tab }">{{ figure.note }}</a> }
            @else { <p class="note" [class.up]="figure.tone === 'green'">{{ figure.note }}</p> }
          </article>
        }
      </div>
      <div class="minor">
        <span><app-icon name="route" [size]="17" />{{ 'admin.activeTrips' | t }} <strong class="num">{{ d.activeTrips }}</strong></span>
        <span><app-icon name="building" [size]="17" />{{ 'nav.businesses' | t }} <strong class="num">{{ d.businesses }}</strong></span>
      </div>
      <div class="grid cols-2 pair">
        <section class="card"><h2>{{ 'admin.activeCities' | t }}</h2>
          <ol class="cities">
            @for (item of cities(); track item.name) {
              <li><span class="name">{{ item.name }}</span><span class="pct num">{{ item.share }} %</span><i class="track"><i [style.width.%]="item.share"></i></i></li>
            } @empty { <li class="muted">{{ 'admin.noTrips' | t }}</li> }
          </ol>
        </section>
        <section class="card"><h2>{{ 'admin.tripsByMode' | t }}</h2>
          @if (slices().length) {
            <div class="donut">
              <svg viewBox="0 0 42 42" role="img" [attr.aria-label]="'admin.tripsByMode' | t">
                <circle cx="21" cy="21" r="15.9155" fill="none" stroke="var(--border)" stroke-width="6" />
                @for (slice of slices(); track slice.name) {
                  <circle cx="21" cy="21" r="15.9155" fill="none" [attr.stroke]="slice.color" stroke-width="6" [attr.stroke-dasharray]="slice.dash" [attr.stroke-dashoffset]="slice.offset" transform="rotate(-90 21 21)" />
                }
                <text x="21" y="20" text-anchor="middle" class="total num">{{ modeTotal().toLocaleString(i18n.lang()) }}</text>
                <text x="21" y="26" text-anchor="middle" class="caption">{{ 'admin.trips' | t }}</text>
              </svg>
              <ul class="legend">
                @for (slice of slices(); track slice.name) { <li><i [style.background]="slice.color"></i><span>{{ slice.name | code: 'mode' }}</span><strong class="num">{{ slice.share }} %</strong></li> }
              </ul>
            </div>
          } @else { <p class="muted mt">{{ 'admin.noTrips' | t }}</p> }
        </section>
      </div>
      <section class="card"><h2>{{ 'admin.tripsPerDay' | t }}</h2><app-bar-chart [data]="d.tripsPerDay" [label]="'admin.tripsPerDay' | t" [format]="day" /></section>
      <section class="card"><div class="row between"><h2>{{ 'admin.activity' | t }}</h2>@if (auth.can('LOGS_VIEW')) { <a class="link" routerLink="journal">{{ 'admin.seeAll' | t }}</a> }</div>
        <ul class="activity">@for (log of d.recentActivity; track log.id) { <li><span class="dot" aria-hidden="true"></span><div><strong>{{ log.action | code: 'log' }}</strong><p class="muted small-text">{{ log.detail }} · {{ log.actor }} · {{ i18n.dateTime(log.createdAt) }}</p></div></li> } @empty { <li class="muted">{{ 'admin.noActivity' | t }}</li> }</ul></section>
    } @else if (!auth.can('STATS_VIEW')) { <p class="notice">{{ 'admin.noStats' | t }}</p> }`,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; } .page-head { margin-bottom: 0; }
    .period select { min-height: 42px; min-width: 190px; font-weight: 600; }
    .figures { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
    .figure { display: grid; gap: 6px; padding: 18px; }
    .top { display: flex; align-items: center; gap: 10px; } .label { color: var(--muted); font-weight: 600; font-size: 14.5px; }
    .tile { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 11px; }
    .tile.green { background: #e3f4e8; color: #1E8E3E; } .tile.teal { background: #dff1f2; color: #0E7C86; }
    .tile.red { background: #fde6e8; color: #CE1126; } .tile.yellow { background: #fff4cf; color: #9a7400; }
    :host-context([data-theme='dark']) .tile { background: rgb(255 255 255 / .08); }
    .value { font: 800 30px/1.1 var(--heading); letter-spacing: -.03em; margin: 4px 0 0; }
    .note { font-size: 13.5px; color: var(--muted); margin: 0; } .note.up { color: var(--primary-ink); font-weight: 600; }
    a.note { color: var(--primary-ink); font-weight: 600; text-decoration: none; } a.note:hover { text-decoration: underline; }
    .minor { display: flex; flex-wrap: wrap; gap: 10px; }
    .minor span { display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 99px; background: var(--card); border: 1px solid var(--border); color: var(--muted); font-size: 14px; }
    .minor strong { color: var(--text); }
    .pair { align-items: stretch; }
    .cities { list-style: none; display: grid; gap: 12px; margin-top: 14px; }
    .cities li { display: grid; grid-template-columns: 1fr auto; gap: 6px 12px; } .name { font-weight: 600; } .pct { color: var(--muted); font-weight: 700; }
    .track { grid-column: 1 / -1; height: 8px; border-radius: 4px; background: var(--border); overflow: hidden; display: block; }
    .track i { display: block; height: 100%; border-radius: 4px; background: linear-gradient(90deg, #1E8E3E, #34C85A); }
    .donut { display: flex; align-items: center; gap: 24px; margin-top: 12px; flex-wrap: wrap; }
    .donut svg { width: 170px; height: 170px; flex: none; }
    .total { font: 800 6.5px var(--heading); fill: var(--text); } .caption { font-size: 3.2px; fill: var(--muted); }
    .legend { list-style: none; display: grid; gap: 10px; flex: 1; min-width: 160px; }
    .legend li { display: grid; grid-template-columns: 12px 1fr auto; align-items: center; gap: 10px; }
    .legend i { width: 12px; height: 12px; border-radius: 3px; }
    .activity { list-style: none; } .activity li { display: flex; gap: 12px; padding: 11px 0; border-top: 1px solid var(--border); overflow-wrap: anywhere; } .activity li:first-child { border: 0; }
    .activity p { margin: 2px 0 0; }
    .dot { width: 9px; height: 9px; margin-top: 7px; flex: none; border-radius: 50%; background: var(--primary-ink); }
    @media (max-width: 1100px) { .figures { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    /* Téléphone : deux chiffres par ligne, cartes plus serrées, anneau centré au-dessus de sa légende. */
    @media (max-width: 640px) {
      .page-head { align-items: center; } .period, .period select { width: 100%; }
      .figures { gap: 10px; }
      .figure { padding: 14px; gap: 4px; }
      .top { flex-direction: column; align-items: flex-start; gap: 8px; }
      .tile { width: 34px; height: 34px; }
      .label { font-size: 13.5px; }
      .value { font-size: 25px; }
      .note { font-size: 12.5px; line-height: 1.35; }
      .minor { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .minor span { border-radius: 12px; padding: 10px 12px; font-size: 13.5px; }
      .minor strong { margin-left: auto; }
      .donut { flex-direction: column; align-items: stretch; } .donut svg { align-self: center; width: 150px; height: 150px; }
    }
    @media (max-width: 330px) { .figures { grid-template-columns: minmax(0, 1fr); } }`,
})
export class AdminDashboardPage extends AdminBase {
  protected readonly auth = inject(AuthService);
  protected readonly periods = [7, 30, 90];
  protected readonly period = signal(30);
  protected readonly data = signal<Dashboard | null>(null);

  protected readonly figures = computed<Figure[]>(() => {
    const d = this.data();
    if (!d) return [];
    const moderate = '/administration/moderation';
    return [
      { label: 'admin.users', value: d.users, icon: 'users', tone: 'green', note: this.i18n.t('admin.newUsersShort', { n: d.newUsers }) },
      { label: 'admin.trips', value: d.trips, icon: 'route', tone: 'teal', note: this.i18n.t('admin.periodTrips', { n: d.periodTrips }) },
      { label: 'nav.reports', value: d.reports, icon: 'warning', tone: 'red', note: this.i18n.t('admin.pendingShort', { n: d.pendingReports }),
        link: d.pendingReports && this.auth.can('REPORTS_VALIDATE') ? moderate : undefined, tab: 'signalements' },
      { label: 'nav.contributions', value: d.contributions, icon: 'pin-plus', tone: 'yellow', note: this.i18n.t('admin.pendingShort', { n: d.pendingContributions }),
        link: d.pendingContributions && this.auth.can('CONTRIBUTIONS_VALIDATE') ? moderate : undefined, tab: 'contributions' },
    ];
  });

  /** Villes les plus actives, en part des trajets de la période qui ont une ville connue. */
  protected readonly cities = computed(() => this.shares(this.data()?.tripsPerCity ?? []).slice(0, 6));

  protected readonly modeTotal = computed(() => (this.data()?.tripsPerMode ?? []).reduce((sum, item) => sum + item.total, 0));
  protected readonly slices = computed<Slice[]>(() => {
    let start = 0;
    let spare = 0;
    return this.shares(this.data()?.tripsPerMode ?? []).map((item) => {
      const length = (item.total / Math.max(1, this.modeTotal())) * RING;
      const slice: Slice = { ...item, color: MODE_COLORS[item.name] ?? SPARE[spare++ % SPARE.length], dash: `${length} ${RING - length}`, offset: -start };
      start += length;
      return slice;
    });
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

  /** Part de chaque élément dans le total, en pour cent entier, du plus grand au plus petit. */
  private shares(items: Count[]): (Count & { share: number })[] {
    const total = items.reduce((sum, item) => sum + item.total, 0);
    return [...items].sort((a, b) => b.total - a.total).map((item) => ({ ...item, share: total ? Math.round((item.total / total) * 100) : 0 }));
  }
}
