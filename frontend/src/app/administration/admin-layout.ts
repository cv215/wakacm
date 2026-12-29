import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { CodePipe, I18n, Key, TranslatePipe } from '../core/i18n/i18n.service';
import { Icon, IconName } from '../shared/icon';
import { MODERATION, PLACES, SETTINGS, hubPermissions } from './admin-hubs';
import { AdminQueue } from './admin-queue';

interface Entry { path: string; label: Key; icon: IconName; permissions?: string[]; exact?: boolean; badge?: () => number }
interface Group { label: Key; entries: Entry[] }

/**
 * Console d'administration : menu latéral vert sombre groupé par domaine (pastille du nombre d'éléments à traiter
 * sur chaque rubrique), barre supérieure (fil d'Ariane, état du système, actualisation, cloche « À traiter ») et
 * contenu à droite. Chaque entrée n'apparaît que si le compte a une permission qui l'ouvre ; le serveur reste seul
 * juge des droits. Sur tablette et téléphone, le menu devient un bandeau qui se déplie en grille.
 */
@Component({
  selector: 'app-admin-layout',
  imports: [CodePipe, Icon, RouterLink, RouterLinkActive, RouterOutlet, TranslatePipe],
  host: { '(document:click)': 'bell.set(false)', '(document:keydown.escape)': 'bell.set(false); open.set(false)' },
  template: `
    <div class="page layout">
      <aside [class.open]="open()">
        <a class="brand" routerLink="/administration" [attr.aria-label]="'nav.admin' | t">
          <span class="mark"><img src="favicon.svg" alt="" width="34" height="34" /></span>
          <span><b class="word"><i class="my">My</i><i class="waka">Waka</i><i class="cm">CM</i></b><small>Admin</small></span>
        </a>
        @if (current(); as entry) {
          <button type="button" class="toggle" aria-controls="admin-nav" [attr.aria-expanded]="open()" (click)="open.set(!open())">
            <app-icon [name]="entry.icon" [size]="19" /><span>{{ entry.label | t }}</span>
            @if (queue.total()) { <b class="pill badge rounded-pill text-bg-danger">{{ queue.total() }}</b> }
            <app-icon class="chev" name="chevron" [size]="18" />
          </button>
        }
        <nav id="admin-nav" class="nav nav-pills" [attr.aria-label]="'nav.admin' | t">
          @for (group of groups(); track group.label) {
            <p class="group">{{ group.label | t }}</p>
            @for (entry of group.entries; track entry.path) {
              <a class="nav-link" [routerLink]="entry.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: !!entry.exact }" (click)="open.set(false)">
                <app-icon [name]="entry.icon" [size]="19" /><span>{{ entry.label | t }}</span>
                @if (entry.badge?.(); as n) { <b class="pill badge rounded-pill text-bg-danger" [attr.aria-label]="'admin.toHandleCount' | t: { n }">{{ n > 99 ? '99+' : n }}</b> }
              </a>
            }
          }
        </nav>
        <div class="foot">
          <a class="site" routerLink="/planificateur"><app-icon name="map" [size]="18" /><span>{{ 'admin.publicSite' | t }}</span></a>
          @if (auth.user(); as user) {
            <div class="who"><span class="avatar" aria-hidden="true">{{ initials() }}</span><span><strong>{{ user.firstName }} {{ user.lastName }}</strong><small>{{ user.role | code: 'role' }}</small></span>
              <button type="button" class="out" (click)="logout()" [attr.aria-label]="'auth.logout' | t" [attr.title]="'auth.logout' | t"><app-icon name="logout" [size]="18" /></button></div>
          }
        </div>
      </aside>
      <div class="content">
        <header class="topbar">
          <nav class="crumbs" aria-label="breadcrumb">
            <ol class="breadcrumb mb-0">
              <li class="breadcrumb-item"><a routerLink="/administration">{{ 'nav.admin' | t }}</a></li>
              @if (current(); as entry) { @if (!entry.exact) { <li class="breadcrumb-item active" aria-current="page">{{ entry.label | t }}</li> } }
            </ol>
          </nav>
          <div class="actions">
            @if (queue.healthy() !== null) {
              <a class="health badge rounded-pill border" [class.bad]="!queue.healthy()" routerLink="/administration/reglages" [queryParams]="{ onglet: 'surveillance' }">
                <span class="pulse" aria-hidden="true"></span><span class="lbl">{{ (queue.healthy() ? 'admin.healthOk' : 'admin.healthKo') | t }}</span>
              </a>
            }
            <button type="button" class="icon btn btn-outline-secondary" (click)="queue.refresh(true)" [disabled]="queue.loading()" [attr.aria-label]="'admin.refresh' | t"
              [attr.title]="queue.updatedAt() ? ('admin.updatedAt' | t: { time: time(queue.updatedAt()!) }) : ('admin.refresh' | t)">
              <app-icon name="refresh" [size]="18" [class.spin]="queue.loading()" />
            </button>
            <div class="pop">
              <button type="button" class="icon bell btn btn-outline-secondary" (click)="toggleBell($event)" [attr.aria-expanded]="bell()" [attr.aria-label]="'admin.toHandle' | t">
                <app-icon name="bell" [size]="19" />@if (queue.total(); as n) { <b class="dot badge rounded-pill text-bg-danger">{{ n > 99 ? '99+' : n }}</b> }
              </button>
              @if (bell()) {
                <div class="bell-menu dropdown-menu show shadow" (click)="$event.stopPropagation()">
                  <h6 class="dropdown-header dd-title">{{ 'admin.toHandle' | t }}</h6>
                  @for (q of queue.entries(); track q.key) {
                    <a class="dd-item dropdown-item" [routerLink]="q.link" [queryParams]="q.tab ? { onglet: q.tab } : {}" (click)="bell.set(false)">
                      <span class="ico" [attr.data-tone]="q.count ? q.tone : 'ok'"><app-icon [name]="q.count ? q.icon : 'check'" [size]="16" /></span>
                      <span class="txt"><strong>{{ q.label | t }}</strong><small>{{ q.count ? (q.hint | t: { n: q.count }) : ('admin.upToDate' | t) }}</small></span>
                      <app-icon name="chevron" [size]="16" />
                    </a>
                  } @empty { <p class="muted small-text">{{ 'admin.nothingToHandle' | t }}</p> }
                </div>
              }
            </div>
          </div>
        </header>
        <router-outlet />
      </div>
    </div>`,
  styles: `
    .layout { display: grid; grid-template-columns: 248px minmax(0, 1fr); gap: 28px; align-items: start; }
    /* Menu latéral : barre sombre Bootstrap (#212529), filet aux couleurs du drapeau, rubrique active en pilule verte. */
    aside { position: sticky; top: 92px; display: flex; flex-direction: column; gap: 18px; min-height: calc(100vh - 124px); padding: 20px 14px; border-radius: .75rem; color: #fff;
      background: #212529; box-shadow: 0 .5rem 1rem rgb(0 0 0 / .15); border-top: 3px solid transparent;
      border-image: linear-gradient(90deg, #007a5e 0 33%, #dc3545 33% 66%, #ffc107 66%) 1; }
    .brand { display: flex; align-items: center; gap: 10px; padding: 4px 8px 14px; border-bottom: 1px solid rgb(255 255 255 / .12); color: #fff; text-decoration: none; }
    .mark { display: grid; place-items: center; width: 44px; height: 44px; flex: none; border-radius: .5rem; background: #fff; box-shadow: 0 4px 12px rgb(0 0 0 / .2); }
    .mark img { width: 36px; height: 36px; }
    .brand span { display: grid; line-height: 1.05; } .brand > span:last-child { gap: 5px; }
    .word { font: 800 22px/1 var(--heading); letter-spacing: -.03em; } .word i { font-style: normal; }
    .my { color: #4fd1a5; } .waka { color: #ff6b77; } .cm { color: #ffc107; }
    .brand small { font-size: 12.5px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: rgb(255 255 255 / .7); }
    #admin-nav { display: grid; gap: 2px; align-content: start; --bs-nav-pills-link-active-bg: #007a5e; --bs-nav-pills-border-radius: .5rem; }
    .group { margin: 14px 0 4px; padding: 0 14px; font-size: 11px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: rgb(255 255 255 / .45); }
    .group:first-child { margin-top: 0; }
    .pill { margin-left: auto; min-width: 22px; line-height: 1.1; border: 0; }
    .foot { margin-top: auto; display: grid; gap: 8px; }
    .site { display: flex; align-items: center; gap: 12px; min-height: 42px; padding: 0 14px; border-radius: .5rem; color: rgb(255 255 255 / .7); text-decoration: none; font-weight: 600; font-size: 14px; }
    .site:hover { background: rgb(255 255 255 / .08); color: #fff; }
    .out { margin-left: auto; display: grid; place-items: center; width: 34px; height: 34px; flex: none; border: 0; border-radius: .375rem; background: rgb(255 255 255 / .08); color: #fff; cursor: pointer; transition: background-color .15s; }
    .out:hover { background: #dc3545; }
    .topbar { position: relative; z-index: 20; display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 20px; padding: 10px 12px 10px 18px; border: 1px solid var(--border); border-radius: .75rem; background: var(--card); box-shadow: var(--shadow); }
    .crumbs { min-width: 0; font-size: 14px; --bs-breadcrumb-divider: '›'; --bs-breadcrumb-item-active-color: var(--text); }
    .crumbs a { color: var(--muted); text-decoration: none; font-weight: 500; } .crumbs a:hover { color: var(--primary-ink); }
    .crumbs .active { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .breadcrumb { flex-wrap: nowrap; min-width: 0; }
    .actions { display: flex; align-items: center; gap: 8px; flex: none; }
    .health { display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 14px; font-size: 13px; font-weight: 600; text-decoration: none;
      background: var(--bs-success-bg-subtle); color: var(--bs-success-text-emphasis); border-color: var(--bs-success-border-subtle) !important; }
    .health.bad { background: var(--bs-danger-bg-subtle); color: var(--bs-danger-text-emphasis); border-color: var(--bs-danger-border-subtle) !important; }
    .pulse { position: relative; width: 9px; height: 9px; border-radius: 50%; background: currentColor; }
    .pulse::after { content: ''; position: absolute; inset: -4px; border-radius: 50%; border: 2px solid currentColor; opacity: 0; animation: ping 1.8s ease-out infinite; }
    .icon { position: relative; display: grid; place-items: center; width: 40px; height: 40px; min-height: 40px; padding: 0; border-radius: .5rem; --bs-btn-color: var(--text); --bs-btn-border-color: var(--border); --bs-btn-hover-bg: var(--bs-tertiary-bg); --bs-btn-hover-color: var(--primary-ink); --bs-btn-hover-border-color: var(--soft-border); --bs-btn-active-bg: var(--bs-secondary-bg); --bs-btn-active-color: var(--primary-ink); --bs-btn-active-border-color: var(--soft-border); }
    .spin { animation: spin .8s linear infinite; }
    .dot { position: absolute; top: -7px; right: -7px; min-width: 20px; padding: .25em .45em; font-size: 10.5px; border: 2px solid var(--card); }
    .pop { position: relative; }
    .bell-menu { right: 0; top: calc(100% + 8px); left: auto; z-index: 30; width: min(340px, 86vw); padding: .5rem; border-radius: .75rem; animation: drop .16s ease-out; }
    .dd-title { font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
    .dd-item { display: flex; align-items: center; gap: 12px; padding: .6rem; border-radius: .5rem; white-space: normal; }
    .dd-item:hover, .dd-item:focus { background: var(--bs-tertiary-bg); color: var(--text); }
    .dd-item .txt { display: grid; flex: 1; min-width: 0; } .dd-item small { color: var(--muted); font-size: 12.5px; }
    .ico { display: grid; place-items: center; width: 34px; height: 34px; flex: none; border-radius: 10px; }
    .ico[data-tone='red'] { background: var(--bs-danger-bg-subtle); color: var(--bs-danger-text-emphasis); } .ico[data-tone='amber'] { background: var(--bs-warning-bg-subtle); color: var(--bs-warning-text-emphasis); }
    .ico[data-tone='blue'] { background: var(--bs-info-bg-subtle); color: var(--bs-info-text-emphasis); } .ico[data-tone='ok'] { background: var(--bs-success-bg-subtle); color: var(--bs-success-text-emphasis); }
    @keyframes ping { 0% { transform: scale(.6); opacity: .8; } 100% { transform: scale(1.8); opacity: 0; } }
    @keyframes spin { to { transform: rotate(360deg); } }
    #admin-nav a { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 0 14px; color: rgb(255 255 255 / .75); text-decoration: none; font-weight: 500; white-space: nowrap; transition: background-color .15s, color .15s; }
    #admin-nav a:hover { background: rgb(255 255 255 / .08); color: #fff; }
    #admin-nav a.active { background: #007a5e; color: #fff; font-weight: 600; box-shadow: 0 .25rem .75rem rgb(0 122 94 / .35); }
    #admin-nav a:focus-visible { outline: 0; box-shadow: 0 0 0 .25rem rgb(255 193 7 / .5); }
    .who { display: flex; align-items: center; gap: 10px; padding: 12px 8px 2px; border-top: 1px solid rgb(255 255 255 / .12); }
    .who > span:nth-child(2) { display: grid; flex: 1; min-width: 0; } .who strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
    .who small { color: rgb(255 255 255 / .65); font-size: 12.5px; }
    .avatar { display: grid; place-items: center; width: 36px; height: 36px; flex: none; border-radius: 50%; background: #ffc107; color: #212529; font-weight: 800; font-size: 14px; }
    .toggle { display: none; }
    .content { min-width: 0; }
    /* Tablette et téléphone : bandeau compact, la liste des rubriques se déplie en grille sous le bandeau. */
    @media (max-width: 1000px) {
      .layout { grid-template-columns: minmax(0, 1fr); gap: 18px; }
      aside { position: static; min-height: 0; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 0 12px; padding: 10px 12px; border-radius: .75rem; }
      .brand { border: 0; padding: 0 4px; } .mark { width: 38px; height: 38px; } .mark img { width: 30px; height: 30px; } .word { font-size: 19px; }
      .toggle { display: flex; align-items: center; gap: 10px; min-height: 46px; min-width: 0; padding: 0 14px; border: 1px solid rgb(255 255 255 / .18); border-radius: .5rem; background: rgb(255 255 255 / .08); color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
      .toggle span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
      .toggle:focus-visible { outline: 0; box-shadow: 0 0 0 .25rem rgb(255 193 7 / .5); }
      .chev { transform: rotate(90deg); transition: transform .2s; } .open .chev { transform: rotate(-90deg); }
      #admin-nav { display: none; grid-column: 1 / -1; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 12px; padding-top: 12px; border-top: 1px solid rgb(255 255 255 / .12); }
      .open #admin-nav { display: grid; animation: drop .18s ease-out; }
      #admin-nav a { min-height: 48px; background: rgb(255 255 255 / .06); }
      #admin-nav a span { overflow: hidden; text-overflow: ellipsis; }
      .foot { grid-column: 3; grid-row: 1; margin: 0; }
      .site { display: none; }
      .who { margin: 0; padding: 0; border: 0; } .who > span:nth-child(2) { display: none; } .out { display: none; }
      .group { grid-column: 1 / -1; margin: 6px 0 0; padding: 0 2px; }
      .toggle .pill { margin-left: 0; }
    }
    @media (max-width: 640px) {
      .brand span { display: none; }
      #admin-nav { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      #admin-nav a { gap: 10px; padding: 0 12px; white-space: normal; line-height: 1.2; font-size: 14.5px; }
    }
    @media (max-width: 640px) { .health .lbl { display: none; } .health { padding: 0 12px; } .topbar { padding: 8px 8px 8px 14px; } }
    @media (max-width: 380px) { .who { display: none; } aside { grid-template-columns: auto minmax(0, 1fr); } }
    @keyframes drop { from { opacity: 0; transform: translateY(-6px); } }
`,
})
export class AdminLayout {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18n);
  /** Liste des rubriques dépliée (tablette et téléphone). */
  protected readonly open = signal(false);
  private readonly url = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => this.router.url)), { initialValue: this.router.url });
  protected readonly queue = inject(AdminQueue);
  protected readonly bell = signal(false);
  private readonly all: Group[] = [
    { label: 'admin.group.overview', entries: [
      { path: '/administration', label: 'admin.dashboardTitle', icon: 'dashboard', exact: true },
    ] },
    { label: 'admin.group.handle', entries: [
      { path: '/administration/moderation', label: 'admin.moderation', icon: 'shield-check', permissions: hubPermissions(MODERATION), badge: () => this.queue.count('REPORTS', 'CONTRIBUTIONS', 'PHOTOS') },
      { path: '/administration/pannes', label: 'admin.errors', icon: 'alert', permissions: ['MONITORING_VIEW'], badge: () => this.queue.count('ERRORS') },
    ] },
    { label: 'admin.group.content', entries: [
      { path: '/administration/utilisateurs', label: 'admin.users', icon: 'users', permissions: ['USERS_MANAGE'] },
      { path: '/administration/lieux-geographie', label: 'admin.placesGeography', icon: 'map', permissions: hubPermissions(PLACES) },
    ] },
    { label: 'admin.group.system', entries: [
      { path: '/administration/fonctionnalites', label: 'admin.features', icon: 'toggle', permissions: ['FEATURES_MANAGE', 'ANNOUNCEMENTS_MANAGE'] },
      { path: '/administration/reglages', label: 'admin.settings', icon: 'settings', permissions: hubPermissions(SETTINGS) },
      { path: '/administration/journal', label: 'admin.auditLog', icon: 'log', permissions: ['LOGS_VIEW'] },
    ] },
  ];
  protected readonly groups = computed(() => {
    this.auth.user();
    return this.all.map((group) => ({ ...group, entries: group.entries.filter((entry) => !entry.permissions || entry.permissions.some((p) => this.auth.can(p))) }))
      .filter((group) => group.entries.length);
  });
  protected readonly entries = computed(() => this.groups().flatMap((group) => group.entries));

  constructor() {
    // Pastilles à jour à chaque changement de page, et toutes les 60 s tant que l'onglet est visible.
    effect(() => {
      this.url();
      untracked(() => void this.queue.refresh());
    });
    const timer = setInterval(() => !document.hidden && void this.queue.refresh(), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  toggleBell(event: Event): void {
    event.stopPropagation();
    this.bell.update((open) => !open);
  }

  time(date: Date): string {
    return date.toLocaleTimeString(this.i18n.lang(), { hour: '2-digit', minute: '2-digit' });
  }

  async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/connexion');
  }

  /** Rubrique ouverte : l'entrée dont l'adresse est la plus longue au début de l'adresse actuelle. */
  protected readonly current = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    return this.entries().filter((e) => (e.exact ? path === e.path : path === e.path || path.startsWith(e.path + '/')))
      .sort((a, b) => b.path.length - a.path.length).at(0) ?? this.entries().at(0) ?? null;
  });
  protected readonly initials = computed(() => {
    const user = this.auth.user();
    return user ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() : '';
  });
}
