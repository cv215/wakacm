import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../core/auth.service';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { Page, UserRow } from '../core/models';
import { Pager } from '../shared/pager';
import { AdminBase } from './admin-base';

@Component({
  selector: 'app-admin-users',
  imports: [CodePipe, FormsModule, Pager, TranslatePipe],
  template: `
    <div class="page-head"><h1>{{ 'admin.users' | t }}</h1>
      <form class="row" role="search" (ngSubmit)="load(0)"><input type="search" name="q" [(ngModel)]="query" [placeholder]="'admin.searchUser' | t" [attr.aria-label]="'admin.searchUser' | t"><button class="btn ghost">{{ 'common.search' | t }}</button></form></div>
    @if (page(); as p) {
      <div class="card table-wrap"><table><thead><tr><th>{{ 'admin.user' | t }}</th><th>{{ 'auth.phone' | t }}</th><th>{{ 'admin.role' | t }}</th><th>{{ 'admin.lastLogin' | t }}</th><th>{{ 'admin.state' | t }}</th><th></th></tr></thead><tbody>
        @for (user of p.items; track user.id) {
          <tr><td><strong>{{ user.firstName }} {{ user.lastName }}</strong><br><span class="muted">{{ user.email }}</span></td><td class="num">{{ user.phone ?? '—' }}</td>
            <td>@if (auth.can('ADMINS_MANAGE') && user.role !== 'SUPER_ADMIN') { <select [ngModel]="user.role" (ngModelChange)="setRole(user, $event)" [attr.aria-label]="'admin.role' | t"><option value="USER">{{ 'role.USER' | t }}</option><option value="ADMIN">{{ 'role.ADMIN' | t }}</option></select> } @else { {{ user.role | code: 'role' }} }</td>
            <td class="num">{{ user.lastLoginAt ? i18n.dateTime(user.lastLoginAt) : '—' }}</td><td><span class="badge" [class.ok]="user.enabled" [class.bad]="!user.enabled">{{ (user.enabled ? 'admin.enabled' : 'admin.disabled') | t }}</span></td>
            <td>@if (user.role === 'USER' || (user.role === 'ADMIN' && auth.can('ADMINS_MANAGE'))) { <button type="button" class="btn small" [class.danger]="user.enabled" [class.ghost]="!user.enabled" (click)="toggle(user)">{{ (user.enabled ? 'admin.suspend' : 'admin.restore') | t }}</button> }</td></tr>
        } @empty { <tr><td colspan="6" class="muted">{{ 'search.empty' | t }}</td></tr> }
      </tbody></table></div><app-pager [page]="p" (go)="load($event)" />
    }`,
  styles: `form input { min-width: 240px; } select { min-height: 42px; min-width: 140px; }`,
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

  private replace(user: UserRow): void {
    this.page.update((page) => ({ ...page!, items: page!.items.map((item) => (item.id === user.id ? user : item)) }));
  }
}
