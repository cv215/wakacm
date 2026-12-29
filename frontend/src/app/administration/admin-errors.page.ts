import { Component, signal } from '@angular/core';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { Page } from '../core/models';
import { Icon } from '../shared/icon';
import { Pager } from '../shared/pager';
import { AdminBase } from './admin-base';

export interface ErrorEvent {
  id: number;
  source: 'SERVER' | 'WEB' | 'MOBILE';
  kind: string;
  message?: string;
  detail?: string;
  path?: string;
  appVersion?: string;
  platform?: string;
  occurrences: number;
  firstSeen: string;
  lastSeen: string;
  resolved: boolean;
}

/** Pannes du serveur, du site et de l'application mobile, regroupées par erreur ; le superadmin les reçoit aussi par e-mail. */
@Component({
  selector: 'app-admin-errors',
  imports: [CodePipe, Icon, Pager, TranslatePipe],
  template: `
    <div class="page-head"><div><h1>{{ 'admin.errors' | t }}</h1><p>{{ 'admin.errorsText' | t }}</p></div></div>
    <div class="chips mb">
      <button type="button" class="chip" [attr.aria-pressed]="!resolved()" (click)="show(false)">{{ 'admin.errorsOpen' | t }}</button>
      <button type="button" class="chip" [attr.aria-pressed]="resolved()" (click)="show(true)">{{ 'admin.errorsResolved' | t }}</button>
    </div>
    @if (page(); as p) {
      <ul class="list">
        @for (e of p.items; track e.id) {
          <li class="err" [class.server]="e.source === 'SERVER'">
            <div class="grow">
              <div class="hrow"><span class="badge" [class.danger]="e.source === 'SERVER'">{{ e.source | code: 'admin.errorSource' }}</span><strong class="kind">{{ e.kind }}</strong><span class="count" [attr.title]="'admin.errorsCount' | t">×{{ e.occurrences }}</span></div>
              @if (e.message) { <p class="msg">{{ e.message }}</p> }
              <p class="muted small-text">{{ 'admin.errorsLast' | t }} {{ i18n.dateTime(e.lastSeen) }} · {{ 'admin.errorsFirst' | t }} {{ i18n.dateTime(e.firstSeen) }}@if (e.path) { · {{ e.path }} }@if (e.appVersion) { · v{{ e.appVersion }} }</p>
              @if (e.platform) { <p class="muted small-text">{{ e.platform }}</p> }
              @if (e.detail) {
                <details><summary>{{ 'admin.errorsCause' | t }}</summary><pre>{{ e.detail }}</pre></details>
              }
            </div>
            <button type="button" class="btn small" [class.ghost]="e.resolved" [disabled]="busy()" (click)="toggle(e)">
              <app-icon [name]="e.resolved ? 'refresh' : 'check'" [size]="16" />{{ (e.resolved ? 'admin.errorsReopen' : 'admin.errorsResolve') | t }}
            </button>
          </li>
        } @empty { <li class="muted">{{ (resolved() ? 'admin.errorsNoneResolved' : 'admin.errorsNone') | t }}</li> }
      </ul>
      <app-pager [page]="p" (go)="load($event)" />
    }`,
  styles: `
    .mb { margin-bottom: 14px; }
    .err { align-items: flex-start; border-left: 4px solid #e0b000; }
    .err.server { border-left-color: #ce1126; }
    .hrow { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .kind { overflow-wrap: anywhere; }
    .count { font-weight: 800; color: var(--primary-ink); }
    .msg { margin: 6px 0 4px; overflow-wrap: anywhere; }
    details { margin-top: 8px; }
    summary { cursor: pointer; font-weight: 700; color: var(--primary-ink); }
    pre { margin: 8px 0 0; padding: 12px; max-height: 320px; overflow: auto; border-radius: 10px; background: #0b1412; color: #d7f5ea; font-size: 12px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }`,
})
export class AdminErrorsPage extends AdminBase {
  protected readonly page = signal<Page<ErrorEvent> | null>(null);
  protected readonly resolved = signal(false);

  constructor() {
    super();
    void this.load(0);
  }

  show(resolved: boolean): void {
    this.resolved.set(resolved);
    void this.load(0);
  }

  load(page: number): Promise<void> {
    return this.run(async () => this.page.set(await this.api.get<Page<ErrorEvent>>('/admin/errors', { resolved: this.resolved(), page })));
  }

  toggle(e: ErrorEvent): Promise<void> {
    return this.run(async () => {
      await this.api.put(`/admin/errors/${e.id}/resolved?value=${!e.resolved}`, {});
      await this.load(this.page()?.page ?? 0);
    }, this.i18n.t(e.resolved ? 'admin.errorsReopened' : 'admin.errorsResolvedDone'));
  }
}
