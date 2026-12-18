import { Component, signal } from '@angular/core';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { AdminLog, Page } from '../core/models';
import { Pager } from '../shared/pager';
import { AdminBase } from './admin-base';

@Component({
  selector: 'app-admin-logs',
  imports: [CodePipe, Pager, TranslatePipe],
  template: `
    <div class="page-head"><h1>{{ 'admin.logs' | t }}</h1></div>
    @if (page(); as p) {
      <div class="card table-wrap"><table><thead><tr><th>{{ 'common.date' | t }}</th><th>{{ 'admin.author' | t }}</th><th>{{ 'admin.action' | t }}</th><th>{{ 'common.details' | t }}</th></tr></thead><tbody>
        @for (log of p.items; track log.id) { <tr><td class="num date">{{ i18n.dateTime(log.createdAt) }}</td><td>{{ log.actor }}</td><td>{{ log.action | code: 'log' }}</td><td class="detail">{{ log.detail }} <span class="muted">{{ log.target }}</span></td></tr> } @empty { <tr><td colspan="4" class="muted">{{ 'admin.noActivity' | t }}</td></tr> }
      </tbody></table></div><app-pager [page]="p" (go)="load($event)" />
    }`,
  styles: `.date { white-space: nowrap; } .detail { overflow-wrap: anywhere; min-width: 220px; }`,
})
export class AdminLogsPage extends AdminBase {
  protected readonly page = signal<Page<AdminLog> | null>(null);

  constructor() {
    super();
    void this.load(0);
  }

  load(page: number): Promise<void> {
    return this.run(async () => this.page.set(await this.api.get<Page<AdminLog>>('/admin/logs', { page })));
  }
}
