import { Component, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { RouterLink } from '@angular/router';
import { AppNotification, Page } from '../core/models';
import { ToastService } from '../core/toast.service';
import { Icon, IconName } from '../shared/icon';
import { Pager } from '../shared/pager';
import { AnnouncementService } from '../announcements/announcement.service';
import { NotificationStore } from './notification.store';

@Component({
  selector: 'app-notifications',
  imports: [Icon, Pager, RouterLink, TranslatePipe],
  template: `
    <div class="page narrow">
      <div class="page-head"><h1>{{ 'nav.notifications' | t }}</h1>
        @if (store.unread()) { <button type="button" class="btn ghost small" [disabled]="busy().has('all')" [attr.aria-busy]="busy().has('all')" (click)="readAll()">{{ 'notifications.readAll' | t }}</button> }</div>
      @if (page(); as p) {
        <ul class="list">
          @for (item of p.items; track item.id) {
            <li [class.unread]="!item.read"><span class="tile"><app-icon [name]="icon(item)" /></span>
              <div class="grow"><strong>{{ title(item) }}</strong>@if (item.comment) { <p>{{ item.comment }}</p> }@if (item.type === 'FEATURE_ANNOUNCED') { <button type="button" class="btn small fix" (click)="showAnnouncement(item)"><app-icon name="star" [size]="16" />{{ 'announce.see' | t }}</button> }@if (item.type === 'CONTRIBUTION_TO_FIX') { <a class="btn small fix" routerLink="/contributions"><app-icon name="wrench" [size]="16" />{{ 'fix.correct' | t }}</a> }<p class="muted small-text">{{ i18n.dateTime(item.createdAt) }}</p></div>
              @if (!item.read) { <button type="button" class="link" [disabled]="busy().has(item.id + '') || busy().has('all')" [attr.aria-busy]="busy().has(item.id + '')" (click)="read(item)">{{ busy().has(item.id + '') ? ('common.loading' | t) : ('notifications.read' | t) }}</button> }</li>
          } @empty { <li class="card empty">{{ 'notifications.empty' | t }}</li> }
        </ul>
        <app-pager [page]="p" (go)="load($event)" />
      }
    </div>`,
  styles: `.fix { margin: 6px 0 4px; gap: 8px; } .unread { background: var(--primary-soft); border-color: var(--soft-border); } .unread .tile { background: var(--card); }`,
})
export class NotificationsPage {
  protected readonly store = inject(NotificationStore);
  protected readonly i18n = inject(I18n);
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly announcements = inject(AnnouncementService);
  protected readonly page = signal<Page<AppNotification> | null>(null);
  /** Marquages en cours : le serveur peut mettre plusieurs secondes à répondre, un second clic ne sert à rien. */
  protected readonly busy = signal<ReadonlySet<string>>(new Set());

  constructor() {
    void this.load(0);
  }

  async load(page: number): Promise<void> {
    try {
      this.page.set((await this.store.load(page)).page);
    } catch (error) {
      this.toasts.error(error);
    }
  }

  async read(item: AppNotification): Promise<void> {
    await this.mark(`/notifications/${item.id}/read`, `${item.id}`);
  }

  async readAll(): Promise<void> {
    await this.mark('/notifications/read-all', 'all');
  }

  async showAnnouncement(item: AppNotification): Promise<void> {
    if (!item.read) void this.read(item);
    if (!(await this.announcements.open(item.subject))) this.toasts.info(this.i18n.t('announce.gone'));
  }

  title(item: AppNotification): string {
    const subject = item.type.startsWith('REPORT') ? this.i18n.code('reportType', item.subject ?? '')
      : item.type === 'ACCOUNT_ROLE_CHANGED' ? this.i18n.code('role', item.subject ?? '') : item.subject ?? '';
    return this.i18n.code('notification', item.type).replace('{subject}', subject);
  }

  icon(item: AppNotification): IconName {
    if (item.type === 'CONTRIBUTION_TO_FIX') return 'wrench';
    if (item.type === 'FEATURE_ANNOUNCED') return 'star';
    return item.type.startsWith('TRIP') ? 'route' : item.type.startsWith('REPORT') ? 'warning' : item.type.startsWith('ACCOUNT') ? 'shield' : 'pin-plus';
  }

  private async mark(path: string, key: string): Promise<void> {
    if (this.busy().has(key)) return;
    this.busy.update((keys) => new Set(keys).add(key));
    try {
      await this.api.post(path);
      await this.load(this.page()?.page ?? 0);
    } catch (error) {
      this.toasts.error(error);
    } finally {
      this.busy.update((keys) => {
        const next = new Set(keys);
        next.delete(key);
        return next;
      });
    }
  }
}
