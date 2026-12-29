import { Component, signal } from '@angular/core';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { SystemStatus } from '../core/models';
import { Icon } from '../shared/icon';
import { AdminBase } from './admin-base';

@Component({
  selector: 'app-admin-monitoring',
  imports: [CodePipe, Icon, TranslatePipe],
  template: `
    <div class="page-head"><div><h1>{{ 'admin.monitoring' | t }}</h1><p>{{ 'monitoring.text' | t }}</p></div><button type="button" class="btn ghost" [disabled]="busy()" (click)="load()"><app-icon name="refresh" [size]="18" />{{ 'monitoring.refresh' | t }}</button></div>
    @if (status(); as s) {
      <ul class="list">
        @for (item of s.components; track item.name) { <li><strong class="grow">{{ item.name | code: 'component' }}</strong><span class="muted num">{{ item.latencyMs }} ms</span><span class="badge" [class.ok]="item.up" [class.bad]="!item.up">{{ (item.up ? 'monitoring.up' : 'monitoring.down') | t }}</span></li> }
        <li><strong class="grow">{{ 'component.MAIL' | t }}</strong><span class="badge" [class.ok]="s.mailConfigured" [class.warn]="!s.mailConfigured">{{ (s.mailConfigured ? 'monitoring.configured' : 'monitoring.notConfigured') | t }}</span></li>
        <li><strong class="grow">{{ 'monitoring.memory' | t }}</strong><span class="num">{{ s.usedMemoryMb }} / {{ s.maxMemoryMb }} {{ 'monitoring.mb' | t }}</span></li>
        <li><strong class="grow">{{ 'monitoring.uptime' | t }}</strong><span class="num">{{ i18n.duration(s.uptimeSeconds) }}</span></li>
      </ul>
    } @else if (busy()) { <p class="muted d-flex align-items-center gap-2" role="status"><span class="spinner-border spinner-border-sm text-success" aria-hidden="true"></span>{{ 'common.loading' | t }}</p> }`,
})
export class AdminMonitoringPage extends AdminBase {
  protected readonly status = signal<SystemStatus | null>(null);

  constructor() {
    super();
    void this.load();
  }

  load(): Promise<void> {
    return this.run(async () => this.status.set(await this.api.get<SystemStatus>('/admin/monitoring')));
  }
}
