import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../core/auth.service';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { Page, UserRow } from '../core/models';
import { Icon } from '../shared/icon';
import { Pager } from '../shared/pager';
import { AdminBase } from './admin-base';

@Component({
  selector: 'app-admin-users',
  imports: [CodePipe, FormsModule, Icon, Pager, TranslatePipe],
  template: `
    <div class="page-head"><h1>{{ 'admin.users' | t }}</h1>
      <form class="search" role="search" (ngSubmit)="load(0)"><app-icon name="search" [size]="18" /><input type="search" name="q" [(ngModel)]="query" [placeholder]="'admin.searchUser' | t" [attr.aria-label]="'admin.searchUser' | t"><button class="btn small">{{ 'common.search' | t }}</button></form></div>
    @if (page(); as p) {
      <div class="card table-wrap"><table><thead><tr><th>{{ 'admin.user' | t }}</th><th>{{ 'auth.phone' | t }}</th><th>{{ 'admin.signedUp' | t }}</th><th>{{ 'admin.role' | t }}</th><th>{{ 'admin.lastLogin' | t }}</th><th>{{ 'admin.state' | t }}</th><th></th></tr></thead><tbody>
        @for (user of p.items; track user.id) {
          <tr><td><div class="who"><span class="avatar" aria-hidden="true">{{ initials(user) }}</span><span><strong>{{ user.firstName }} {{ user.lastName }}</strong><br><span class="muted small-text">{{ user.email }}</span></span></div></td><td class="num nowrap">{{ user.phone ?? '—' }}</td><td class="num nowrap">{{ i18n.date(user.createdAt) }}</td>
            <td>@if (auth.can('ADMINS_MANAGE') && user.role !== 'SUPER_ADMIN') { <select [ngModel]="user.role" (ngModelChange)="setRole(user, $event)" [attr.aria-label]="'admin.role' | t"><option value="USER">{{ 'role.USER' | t }}</option><option value="ADMIN">{{ 'role.ADMIN' | t }}</option></select> } @else { {{ user.role | code: 'role' }} }</td>
            <td class="num">{{ user.lastLoginAt ? i18n.dateTime(user.lastLoginAt) : '—' }}</td><td><span class="badge" [class.ok]="user.enabled" [class.bad]="!user.enabled">{{ (user.enabled ? 'admin.enabled' : 'admin.disabled') | t }}</span></td>
            <td>@if (user.role === 'USER' || (user.role === 'ADMIN' && auth.can('ADMINS_MANAGE'))) { <button type="button" class="btn small" [class.danger]="user.enabled" [class.ghost]="!user.enabled" (click)="toggle(user)">{{ (user.enabled ? 'admin.suspend' : 'admin.restore') | t }}</button> }</td></tr>
        } @empty { <tr><td colspan="7" class="muted">{{ 'search.empty' | t }}</td></tr> }
      </tbody></table></div><app-pager [page]="p" (go)="load($event)" />
    }`,
  styles: `
    .search { display: flex; align-items: center; gap: 8px; padding: 4px 4px 4px 14px; border: 1px solid var(--input-border); border-radius: 12px; background: var(--card); color: var(--muted); }
    .search input { border: 0 !important; background: none !important; min-width: 260px; min-height: 40px !important; padding: 0 !important; box-shadow: none !important; }
    select { min-height: 40px; min-width: 140px; }
    .who { display: flex; align-items: center; gap: 12px; }
    .avatar { display: grid; place-items: center; width: 38px; height: 38px; flex: none; border-radius: 50%; background: var(--primary-soft); color: var(--primary-ink); font-weight: 800; font-size: 14px; }
    .nowrap { white-space: nowrap; }
    @media (max-width: 640px) { .search { width: 100%; } .search input { min-width: 0; flex: 1; } }`,
})
export class AdminUsersPage extends AdminBase {
  protected readonly auth = inject(AuthService);
  protected readonly page = signal<Page<UserRow> | null>(null);
  protected query = '';

  constructor() {
    super();
    void this.load(0);
  }

  load(page: number): Promise<void> {
    return this.run(async () => this.page.set(await this.api.get<Page<UserRow>>('/admin/users', { q: this.query, page })));
  }

  toggle(user: UserRow): Promise<void> {
    return this.run(async () => this.replace(await this.api.put<UserRow>(`/admin/users/${user.id}/status`, { enabled: !user.enabled })), this.i18n.t('common.saved'));
  }

  setRole(user: UserRow, role: string): Promise<void> {
    return this.run(async () => this.replace(await this.api.put<UserRow>(`/admin/users/${user.id}/role`, { role })), this.i18n.t('common.saved'));
  }

  initials(user: UserRow): string {
    return `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase();
  }

  private replace(user: UserRow): void {
    this.page.update((page) => ({ ...page!, items: page!.items.map((item) => (item.id === user.id ? user : item)) }));
  }
}
