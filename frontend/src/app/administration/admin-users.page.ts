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
    <div class="page-head"><h1>{{ 'admin.users' | t }}</h1>@if (page(); as p) { <span class="badge total num">{{ 'admin.usersTotal' | t: { n: p.total } }}</span> }</div>
      <form class="search" role="search" (ngSubmit)="load(0)"><app-icon name="search" [size]="18" /><input type="search" name="q" [(ngModel)]="query" [placeholder]="'admin.searchUser' | t" [attr.aria-label]="'admin.searchUser' | t"><button class="btn small" [attr.aria-label]="'common.search' | t"><app-icon class="go" name="search" [size]="18" /><span class="word">{{ 'common.search' | t }}</span></button></form>
    @if (page(); as p) {
      <div class="card table-wrap stack users"><table><thead><tr><th>{{ 'admin.user' | t }}</th><th>{{ 'auth.phone' | t }}</th><th>{{ 'admin.signedUp' | t }}</th><th>{{ 'admin.role' | t }}</th><th>{{ 'admin.lastLogin' | t }}</th><th>{{ 'admin.state' | t }}</th><th></th></tr></thead><tbody>
        @for (user of p.items; track user.id) {
          <tr><td class="ident lead"><div class="who"><span class="avatar" aria-hidden="true">{{ initials(user) }}</span><span><strong>{{ user.firstName }} {{ user.lastName }}</strong><span class="mail muted small-text" [title]="user.email">{{ user.email }}</span></span></div></td><td class="num nowrap" [attr.data-label]="'auth.phone' | t">{{ user.phone ?? '—' }}</td><td class="num nowrap" [attr.data-label]="'admin.signedUp' | t">{{ i18n.date(user.createdAt) }}</td>
            <td [attr.data-label]="'admin.role' | t">@if (auth.can('ADMINS_MANAGE') && user.role !== 'SUPER_ADMIN') { <select [ngModel]="user.role" (ngModelChange)="setRole(user, $event)" [attr.aria-label]="'admin.role' | t"><option value="USER">{{ 'role.USER' | t }}</option><option value="ADMIN">{{ 'role.ADMIN' | t }}</option></select> } @else { {{ user.role | code: 'role' }} }</td>
            <td class="num" [attr.data-label]="'admin.lastLogin' | t">{{ user.lastLoginAt ? i18n.dateTime(user.lastLoginAt) : '—' }}</td><td class="state"><span class="badge" [class.ok]="user.enabled" [class.bad]="!user.enabled">{{ (user.enabled ? 'admin.enabled' : 'admin.disabled') | t }}</span></td>
            <td class="actions">@if (user.role === 'USER' || (user.role === 'ADMIN' && auth.can('ADMINS_MANAGE'))) { <button type="button" class="btn small" [class.danger]="user.enabled" [class.ghost]="!user.enabled" (click)="toggle(user)">{{ (user.enabled ? 'admin.suspend' : 'admin.restore') | t }}</button> }</td></tr>
        } @empty { <tr><td colspan="7" class="muted">{{ 'search.empty' | t }}</td></tr> }
      </tbody></table></div><app-pager [page]="p" (go)="load($event)" />
    }`,
  styles: `
    .search { display: flex; align-items: center; gap: 10px; margin-bottom: 16px; padding: 5px 5px 5px 16px; border: 1px solid var(--input-border); border-radius: 14px; background: var(--card); color: var(--muted); box-shadow: var(--shadow); transition: border-color .15s, box-shadow .15s; }
    .search:focus-within { border-color: var(--soft-border); box-shadow: 0 0 0 4px color-mix(in srgb, var(--admin-green, var(--primary-ink)) 14%, transparent); }
    .search input { flex: 1; min-width: 0; border: 0 !important; background: none !important; min-height: 44px !important; padding: 0 !important; box-shadow: none !important; outline: none; }
    .total { font-size: 13px; }
    .go { display: none; }
    @media (max-width: 640px) { .search > app-icon, .word { display: none; } .go { display: inline-flex; } .search { padding-left: 14px; } }
    select { min-height: 40px; min-width: 140px; }
    .who { display: flex; align-items: center; gap: 12px; }
    .avatar { display: grid; place-items: center; width: 38px; height: 38px; flex: none; border-radius: 50%; background: var(--primary-soft); color: var(--primary-ink); font-weight: 800; font-size: 14px; }
    .nowrap { white-space: nowrap; }
    .who > span { display: grid; min-width: 0; }
    .mail { max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    @container admin (max-width: 860px) { .mail { max-width: 100%; } }
    /* Tablette étroite et téléphone (fiches .stack) : nom et état sur la première ligne, bouton sur toute la largeur. */
    @container admin (max-width: 860px) {
      .users td.ident { grid-column: 1; text-align: left; }
      .users td.state { grid-column: 2; grid-row: 1; border: 0 !important; align-self: start; padding-top: 10px; }
      .users td.actions { padding-bottom: 0; } .users td.actions .btn { width: 100%; }
      .users td select { min-width: 0; width: auto; max-width: 62%; }
    }`,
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
