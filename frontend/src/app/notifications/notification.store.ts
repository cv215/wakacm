import { Injectable, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { NotificationList } from '../core/models';

@Injectable({ providedIn: 'root' })
export class NotificationStore {
  private readonly api = inject(Api);
  readonly unread = signal(0);

  async refresh(): Promise<void> {
    try {
      await this.load(0, 1);
    } catch {
      // Le compteur se mettra à jour au prochain chargement.
    }
  }

  async load(page: number, size = 20): Promise<NotificationList> {
    const list = await this.api.get<NotificationList>('/notifications', { page, size });
    this.unread.set(list.unread);
    return list;
  }
}
