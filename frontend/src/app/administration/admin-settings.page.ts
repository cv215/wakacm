import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../core/auth.service';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { PermissionInfo, Setting } from '../core/models';
import { AdminBase } from './admin-base';

@Component({
  selector: 'app-admin-settings',
  imports: [CodePipe, FormsModule, TranslatePipe],
  template: `
    <div class="page-head"><h1>{{ 'admin.settings' | t }}</h1></div>
    <div class="grid cols-2 start">
      <section class="card"><h2>{{ 'settings.alerts' | t }}</h2>@for (item of settings(); track item.key) { <form class="hrow mt end" (ngSubmit)="save(item)"><label class="field grow"><span>{{ item.key | code: 'setting' }}</span><input type="number" min="1" max="10000" name="value" [(ngModel)]="item.value"></label><button class="btn ghost" [disabled]="busy()">{{ 'common.save' | t }}</button></form> }</section>
      @if (auth.can('ADMINS_MANAGE')) {
        <section class="card"><h2>{{ 'settings.permissions' | t }}</h2><p class="muted">{{ 'settings.permissionsText' | t }}</p>
          @for (item of permissions(); track item.code) { <label class="check"><input type="checkbox" [(ngModel)]="item.granted" [disabled]="item.superAdminOnly">{{ item.code | code: 'permission' }}@if (item.superAdminOnly) { <span class="badge">{{ 'settings.reserved' | t }}</span> }</label> }
          <button type="button" class="btn mt" [disabled]="busy()" (click)="savePermissions()">{{ 'common.save' | t }}</button></section>
      }
    </div>`,
  styles: `.start { align-items: start; } .end { align-items: flex-end; } .end .field { margin: 0; }`,
})
export class AdminSettingsPage extends AdminBase {
  protected readonly auth = inject(AuthService);
  protected readonly settings = signal<Setting[]>([]);
  protected readonly permissions = signal<PermissionInfo[]>([]);

  constructor() {
    super();
    void this.run(async () => {
      this.settings.set(await this.api.get<Setting[]>('/admin/settings'));
      if (this.auth.can('ADMINS_MANAGE')) this.permissions.set(await this.api.get<PermissionInfo[]>('/admin/permissions'));
    });
  }

  save(item: Setting): Promise<void> {
    return this.run(() => this.api.put(`/admin/settings/${item.key}`, { value: item.value }), this.i18n.t('common.saved'));
  }

  savePermissions(): Promise<void> {
    const permissions = this.permissions().filter((p) => p.granted && !p.superAdminOnly).map((p) => p.code);
    return this.run(async () => this.permissions.set(await this.api.put<PermissionInfo[]>('/admin/permissions', { permissions })), this.i18n.t('common.saved'));
  }
}
