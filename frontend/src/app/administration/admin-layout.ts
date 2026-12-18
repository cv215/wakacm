import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { Key, TranslatePipe } from '../core/i18n/i18n.service';
import { Icon, IconName } from '../shared/icon';

interface Entry { path: string; label: Key; icon: IconName; permission?: string }

@Component({
  selector: 'app-admin-layout',
  imports: [Icon, RouterLink, RouterLinkActive, RouterOutlet, TranslatePipe],
  template: `
    <div class="page layout">
      <nav [attr.aria-label]="'nav.admin' | t">
        @for (entry of entries(); track entry.path) { <a [routerLink]="entry.path" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: entry.path === '/administration' }"><app-icon [name]="entry.icon" [size]="18" />{{ entry.label | t }}</a> }
      </nav>
      <div class="content"><router-outlet /></div>
    </div>`,
  styles: `
    .layout { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 28px; }
    nav { display: grid; gap: 2px; align-content: start; position: sticky; top: 96px; height: max-content; }
    a { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 0 12px; border-radius: 9px; color: var(--muted); text-decoration: none; font-weight: 600; white-space: nowrap; }
    a:hover { color: var(--text); background: var(--card); }
    a.on { background: var(--primary-soft); color: var(--primary-ink); }
    @media (max-width: 1000px) { .layout { grid-template-columns: minmax(0, 1fr); gap: 18px; } nav { position: static; display: flex; overflow-x: auto; padding-bottom: 6px; } }`,
})
export class AdminLayout {
  private readonly auth = inject(AuthService);
  private readonly all: Entry[] = [
    { path: '/administration', label: 'admin.dashboard', icon: 'dashboard' },
    { path: '/administration/signalements', label: 'nav.reports', icon: 'warning', permission: 'REPORTS_VALIDATE' },
    { path: '/administration/contributions', label: 'nav.contributions', icon: 'pin-plus', permission: 'CONTRIBUTIONS_VALIDATE' },
    { path: '/administration/utilisateurs', label: 'admin.users', icon: 'users', permission: 'USERS_MANAGE' },
    { path: '/administration/geographie', label: 'admin.geography', icon: 'map', permission: 'GEOGRAPHY_MANAGE' },
    { path: '/administration/lieux', label: 'admin.landmarks', icon: 'landmark', permission: 'LANDMARKS_MANAGE' },
    { path: '/administration/etablissements', label: 'nav.businesses', icon: 'building', permission: 'BUSINESSES_MANAGE' },
    { path: '/administration/fonctionnalites', label: 'admin.features', icon: 'toggle', permission: 'FEATURES_MANAGE' },
    { path: '/administration/parametres', label: 'admin.settings', icon: 'settings', permission: 'SETTINGS_MANAGE' },
    { path: '/administration/surveillance', label: 'admin.monitoring', icon: 'activity', permission: 'MONITORING_VIEW' },
    { path: '/administration/journal', label: 'admin.logs', icon: 'log', permission: 'LOGS_VIEW' },
  ];
  protected readonly entries = computed(() => {
    this.auth.user();
    return this.all.filter((entry) => !entry.permission || this.auth.can(entry.permission));
  });
}
