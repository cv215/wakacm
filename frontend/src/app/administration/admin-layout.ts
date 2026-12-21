import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { CodePipe, Key, TranslatePipe } from '../core/i18n/i18n.service';
import { Icon, IconName } from '../shared/icon';
import { MODERATION, PLACES, SETTINGS, hubPermissions } from './admin-hubs';

interface Entry { path: string; label: Key; icon: IconName; permissions?: string[]; exact?: boolean }

/**
 * Espace d'administration de la maquette : barre latérale vert sombre (logo WAKACM Admin, six entrées) et contenu
 * à droite. Chaque entrée n'apparaît que si le compte a une permission qui l'ouvre. Sur tablette et téléphone, la barre
 * devient un bandeau qui montre la rubrique ouverte ; un bouton déplie la liste des rubriques en grille, refermée
 * dès qu'on en choisit une (ou avec Échap).
 */
@Component({
  selector: 'app-admin-layout',
  imports: [CodePipe, Icon, RouterLink, RouterLinkActive, RouterOutlet, TranslatePipe],
  template: `
    <div class="page layout" (keydown.escape)="open.set(false)">
      <aside [class.open]="open()">
        <a class="brand" routerLink="/administration" [attr.aria-label]="'nav.admin' | t">
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <path d="M6 54 C14 34 24 26 34 26 C46 26 54 38 60 54 Z" fill="#1E7A34" />
            <path d="M12 54 C20 40 28 34 36 34 C46 34 52 42 56 54 Z" fill="#2FA24A" />
            <path d="M30 54 L38 40" stroke="#FCD116" stroke-width="4" stroke-linecap="round" />
            <path d="M34 4 C26 4 21 10 21 17 C21 26 34 38 34 38 C34 38 47 26 47 17 C47 10 42 4 34 4 Z" fill="#CE1126" />
            <circle cx="34" cy="17" r="5" fill="#fff" />
          </svg>
          <span><b class="word"><i class="waka">WAKA</i><i class="c">C</i><i class="m">M</i></b><small>Admin</small></span>
        </a>
        @if (current(); as entry) {
          <button type="button" class="toggle" aria-controls="admin-nav" [attr.aria-expanded]="open()" (click)="open.set(!open())">
            <app-icon [name]="entry.icon" [size]="19" /><span>{{ entry.label | t }}</span><app-icon class="chev" name="chevron" [size]="18" />
          </button>
        }
        <nav id="admin-nav" [attr.aria-label]="'nav.admin' | t">
          @for (entry of entries(); track entry.path) {
            <a [routerLink]="entry.path" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: !!entry.exact }" (click)="open.set(false)"><app-icon [name]="entry.icon" [size]="19" /><span>{{ entry.label | t }}</span></a>
          }
        </nav>
        @if (auth.user(); as user) {
          <div class="who"><span class="avatar" aria-hidden="true">{{ initials() }}</span><span><strong>{{ user.firstName }} {{ user.lastName }}</strong><small>{{ user.role | code: 'role' }}</small></span></div>
        }
      </aside>
      <div class="content"><router-outlet /></div>
    </div>`,
  styles: `
    .layout { display: grid; grid-template-columns: 248px minmax(0, 1fr); gap: 28px; align-items: start; }
    aside { position: sticky; top: 92px; display: flex; flex-direction: column; gap: 18px; min-height: calc(100vh - 124px); padding: 20px 14px; border-radius: 18px; color: #fff;
      background: linear-gradient(180deg, #0f4a22 0%, #0a3519 55%, #06200f 100%); box-shadow: 0 10px 30px rgb(6 32 15 / .25); }
    .brand { display: flex; align-items: center; gap: 10px; padding: 4px 8px 14px; border-bottom: 1px solid rgb(255 255 255 / .12); color: #fff; text-decoration: none; }
    .brand svg { width: 42px; height: 42px; flex: none; }
    .brand span { display: grid; line-height: 1.05; }
    .word { font: 800 22px/1 var(--heading); letter-spacing: -.03em; } .word i { font-style: normal; }
    .waka { color: #34C85A; } .c { color: #ff4d5e; } .m { color: #FCD116; }
    .brand small { font-size: 12.5px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: rgb(255 255 255 / .7); }
    nav { display: grid; gap: 4px; }
    nav a { display: flex; align-items: center; gap: 12px; min-height: 46px; padding: 0 14px; border-radius: 11px; color: rgb(255 255 255 / .78); text-decoration: none; font-weight: 600; white-space: nowrap; transition: background .15s, color .15s; }
    nav a:hover { background: rgb(255 255 255 / .08); color: #fff; }
    nav a.on { background: #fff; color: #0f4a22; box-shadow: 0 4px 14px rgb(0 0 0 / .18); }
    nav a:focus-visible { outline: 3px solid #FCD116; outline-offset: 2px; }
    .who { margin-top: auto; display: flex; align-items: center; gap: 10px; padding: 12px 8px 2px; border-top: 1px solid rgb(255 255 255 / .12); }
    .who span:last-child { display: grid; min-width: 0; } .who strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
    .who small { color: rgb(255 255 255 / .65); font-size: 12.5px; }
    .avatar { display: grid; place-items: center; width: 36px; height: 36px; flex: none; border-radius: 50%; background: #FCD116; color: #06200f; font-weight: 800; font-size: 14px; }
    .toggle { display: none; }
    .content { min-width: 0; }
    /* Tablette et téléphone : bandeau compact, la liste des rubriques se déplie en grille sous le bandeau. */
    @media (max-width: 1000px) {
      .layout { grid-template-columns: minmax(0, 1fr); gap: 18px; }
      aside { position: static; min-height: 0; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 0 12px; padding: 10px 12px; border-radius: 16px; }
      .brand { border: 0; padding: 0 4px; } .brand svg { width: 36px; height: 36px; } .word { font-size: 19px; }
      .toggle { display: flex; align-items: center; gap: 10px; min-height: 46px; min-width: 0; padding: 0 14px; border: 1px solid rgb(255 255 255 / .18); border-radius: 12px; background: rgb(255 255 255 / .08); color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
      .toggle span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
      .toggle:focus-visible { outline: 3px solid #FCD116; outline-offset: 2px; }
      .chev { transform: rotate(90deg); transition: transform .2s; } .open .chev { transform: rotate(-90deg); }
      nav { display: none; grid-column: 1 / -1; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 12px; padding-top: 12px; border-top: 1px solid rgb(255 255 255 / .12); }
      .open nav { display: grid; animation: drop .18s ease-out; }
      nav a { min-height: 48px; background: rgb(255 255 255 / .06); }
      nav a span { overflow: hidden; text-overflow: ellipsis; }
      .who { grid-column: 3; grid-row: 1; margin: 0; padding: 0; border: 0; } .who span:last-child { display: none; }
    }
    @media (max-width: 640px) {
      .brand span { display: none; }
      nav { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      nav a { gap: 10px; padding: 0 12px; white-space: normal; line-height: 1.2; font-size: 14.5px; }
    }
    @media (max-width: 380px) { .who { display: none; } aside { grid-template-columns: auto minmax(0, 1fr); } }
    @keyframes drop { from { opacity: 0; transform: translateY(-6px); } }
`,
})
export class AdminLayout {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  /** Liste des rubriques dépliée (tablette et téléphone). */
  protected readonly open = signal(false);
  private readonly url = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => this.router.url)), { initialValue: this.router.url });
  private readonly all: Entry[] = [
    { path: '/administration', label: 'admin.dashboardTitle', icon: 'dashboard', exact: true },
    { path: '/administration/utilisateurs', label: 'admin.users', icon: 'users', permissions: ['USERS_MANAGE'] },
    { path: '/administration/moderation', label: 'admin.moderation', icon: 'shield-check', permissions: hubPermissions(MODERATION) },
    { path: '/administration/lieux-geographie', label: 'admin.placesGeography', icon: 'map', permissions: hubPermissions(PLACES) },
    { path: '/administration/reglages', label: 'admin.settings', icon: 'settings', permissions: hubPermissions(SETTINGS) },
    { path: '/administration/journal', label: 'admin.auditLog', icon: 'log', permissions: ['LOGS_VIEW'] },
  ];
  protected readonly entries = computed(() => {
    this.auth.user();
    return this.all.filter((entry) => !entry.permissions || entry.permissions.some((p) => this.auth.can(p)));
  });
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
