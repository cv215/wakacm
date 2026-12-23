import { Component, signal } from '@angular/core';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { AdminLog, Page } from '../core/models';
import { Icon } from '../shared/icon';
import { Pager } from '../shared/pager';
import { AdminBase } from './admin-base';
import { logLook } from './log-icon';

@Component({
  selector: 'app-admin-logs',
  imports: [CodePipe, Icon, Pager, TranslatePipe],
  template: `
    <div class="page-head"><h1>{{ 'admin.logs' | t }}</h1>@if (page(); as p) { <span class="muted">{{ 'admin.logsTotal' | t: { n: p.total } }}</span> }</div>
    @if (page(); as p) {
      <div class="card table-wrap stack"><table><thead><tr><th>{{ 'admin.action' | t }}</th><th>{{ 'common.date' | t }}</th><th>{{ 'admin.author' | t }}</th><th>{{ 'common.details' | t }}</th></tr></thead><tbody>
        @for (log of p.items; track log.id) { <tr><td class="lead"><span class="act"><span class="ico" [attr.data-tone]="look(log.action).tone" aria-hidden="true"><app-icon [name]="look(log.action).icon" [size]="16" /></span><strong>{{ log.action | code: 'log' }}</strong></span></td><td class="num date" [attr.data-label]="'common.date' | t">{{ i18n.dateTime(log.createdAt) }}</td><td [attr.data-label]="'admin.author' | t">{{ log.actor }}</td><td class="detail" [attr.data-label]="'common.details' | t"><span>{{ log.detail }} <span class="muted">{{ log.target }}</span></span></td></tr> } @empty { <tr><td colspan="4" class="muted">{{ 'admin.noActivity' | t }}</td></tr> }
      </tbody></table></div><app-pager [page]="p" (go)="load($event)" />
    }`,
  styles: `.act { display: inline-flex; align-items: center; gap: 10px; }
    .ico { display: grid; place-items: center; width: 32px; height: 32px; flex: none; border-radius: 10px; background: #dff1f2; color: #0E7C86; }
    .ico[data-tone='red'] { background: #fde6e8; color: #CE1126; } .ico[data-tone='amber'] { background: #fff4cf; color: #9a7400; }
    .ico[data-tone='blue'] { background: #e3eefc; color: #1f5fa8; } .ico[data-tone='green'] { background: #e3f4e8; color: #1E8E3E; }
    :host-context([data-theme='dark']) .ico { background: rgb(255 255 255 / .08); }
    .date { white-space: nowrap; } .detail { overflow-wrap: anywhere; min-width: 220px; } @container admin (max-width: 860px) { .detail { min-width: 0; } }`,
})
export class AdminLogsPage extends AdminBase {
  protected readonly page = signal<Page<AdminLog> | null>(null);
  protected readonly look = logLook;

  constructor() {
    super();
    void this.load(0);
  }

  load(page: number): Promise<void> {
    return this.run(async () => this.page.set(await this.api.get<Page<AdminLog>>('/admin/logs', { page })));
  }
}
